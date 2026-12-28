import { prepareShop } from "./shop-catalog.mjs";
import { checkoutResult } from "./shopify.mjs";

// Server only. Storage and the authenticated Shop client must belong to the same
// buyer session. Never accept a checkout document or instrument from a browser.
function review(c, offer, limit) {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 1 ||
    limit > 9999999 ||
    offer.category !== "catalog" ||
    typeof c.id !== "string" ||
    !c.id
  )
    throw Error("Invalid checkout");
  const { total, over, url } = checkoutResult(c, offer, limit);
  if (over) return { status: "over_budget", total };
  const fallback = { status: "merchant", url: c.continue_url };
  if (!url || c.status !== "ready_for_complete") return fallback;
  const summaries =
    c.messages?.filter((m) => m.code === "checkout_summary") ?? [];
  const [summary] = summaries;
  const methods = c.payment?.instruments;
  if (
    summaries.length !== 1 ||
    summary.type !== "warning" ||
    summary.content_type !== "markdown" ||
    typeof summary.content !== "string" ||
    !summary.content.trim() ||
    c.messages.some((m) => m.type === "error") ||
    !Array.isArray(methods) ||
    !methods.length ||
    methods.some(
      (m) =>
        !m ||
        m.handler_id !== "shop_pay" ||
        m.type !== "shop_pay" ||
        typeof m.id !== "string" ||
        !m.id ||
        typeof m.display?.description !== "string" ||
        !m.display.description.trim(),
    ) ||
    new Set(methods.map((m) => m.display.description)).size !==
      methods.length ||
    new Set(methods.map((m) => m.id)).size !== methods.length
  )
    return fallback;
  return {
    status: "review",
    merchant: offer.merchant,
    total,
    currency: "USD",
    summary: summary.content,
    methods: methods.map((m) => m.display.description),
    notices: c.messages.filter((m) => m !== summary).map((m) => m.content),
  };
}

async function fingerprint(terms, view) {
  const bytes = new TextEncoder().encode(JSON.stringify([terms, view]));
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
  ).join(".");
}

export async function stagePayment(storage, c, offer, limit) {
  const view = review(c, offer, limit);
  if (view.status !== "review") return view;
  const approval = crypto.randomUUID();
  const key = JSON.stringify([offer.host, c.id]);
  // Retain no instrument credentials. Re-read them only after approval.
  const { payment, ...terms } = c;
  const record = {
    approval,
    expires: Date.now() + 300000,
    fingerprint: await fingerprint(terms, view),
    offer,
    limit,
    methods: payment.instruments.map((m) => m.id),
    total: view.total,
  };
  await storage.transaction(async (tx) => {
    const prior = await tx.get(key);
    if (prior && (prior.attempted || prior.expires > Date.now()))
      throw Error("Checkout already staged");
    await tx.put(key, record);
  });
  return { ...view, approval, checkoutId: c.id, shop: offer.host };
}

export async function approvePayment(storage, call, input) {
  const { shop, checkoutId: id, approval, method, total } = input;
  const key = JSON.stringify([shop, id]);
  const pending = await storage.get(key);
  if (
    !pending?.approval ||
    approval !== pending.approval ||
    pending.expires <= Date.now() ||
    !Number.isInteger(method) ||
    !pending.methods[method] ||
    total !== pending.total
  )
    throw Error("Approval unavailable");
  const fresh = await call("get_checkout", { shop, id });
  const view = review(fresh, pending.offer, pending.limit);
  const { payment, ...terms } = fresh;
  if (
    view.status !== "review" ||
    payment.instruments[method]?.id !== pending.methods[method] ||
    (await fingerprint(terms, view)) !== pending.fingerprint
  )
    throw Error("Checkout changed. Review again.");
  // Commit before the network call, including when a second tab races us.
  await storage.transaction(async (tx) => {
    const record = await tx.get(key);
    if (record?.approval !== approval || record.expires <= Date.now())
      throw Error("Approval unavailable");
    await tx.put(key, { attempted: true });
  });
  const instrument = { ...payment.instruments[method], selected: true };
  return submitOnce(
    call,
    shop,
    id,
    instrument,
    pending.offer,
    pending.limit,
    fresh.continue_url,
    { reviewer: "human" },
  );
}

async function submitOnce(
  call,
  shop,
  id,
  instrument,
  offer,
  limit,
  url,
  context,
) {
  for (const operation of ["complete_checkout", "get_checkout"]) {
    try {
      const result = await call(operation, {
        shop,
        id,
        ...(operation === "complete_checkout"
          ? { checkout: { context, payment: { instruments: [instrument] } } }
          : {}),
      });
      if (result?.id === id && result.status === "requires_escalation") {
        const checked = checkoutResult(result, offer, limit);
        if (checked.url)
          return { status: "merchant", url: result.continue_url };
      }
      if (
        result?.id === id &&
        result.status === "completed" &&
        result.order?.id
      )
        return {
          status: "completed",
          orderId: result.order.id,
          messages: (result.messages ?? []).map((m) => m.content),
        };
    } catch {
      /* Never retry a payment or log the provider payload. */
    }
  }
  return { status: "unconfirmed", url };
}

// Shop enforces permission scope at checkout. Never switch cards or retry.
function permissionFor(account, host, amount) {
  const rules = account.spend_permissions ?? [];
  const specific = rules.filter(
    (p) => Array.isArray(p.shops) && p.shops.includes(host),
  );
  const eligible = specific.length
    ? specific
    : rules.filter((p) => !p.shops?.length);
  const [p] = eligible;
  if (
    eligible.length !== 1 ||
    !p?.id ||
    p.status !== "active" ||
    p.currency !== "USD" ||
    [p.approval_limit, p.per_purchase_limit, p.allowance?.remaining].some(
      (n) => n != null && (!Number.isSafeInteger(n) || n < amount),
    )
  )
    return;
  return p;
}

export async function delegateOffer(db, call, input) {
  const { id, host, merchant, storeId, domain, name, options, cents, limit } =
    input;
  if (
    !Number.isSafeInteger(limit) ||
    limit < cents ||
    limit > 9999999 ||
    !Number.isSafeInteger(cents) ||
    cents < 1 ||
    input.category !== "catalog"
  )
    return {};
  const account = await call("get_account", {});
  const permission = permissionFor(account, host, cents);
  if (!permission) return {};
  const ticket = crypto.randomUUID();
  await db.put("delegation", {
    ticket,
    expires: Date.now() + 300000,
    permission: permission.id,
    offer: { id, host, merchant, storeId, domain, name, options, cents, limit },
  });
  return { ticket };
}

export async function buyForShopper(db, call, input) {
  // Consume before creating a checkout. All subsequent calls use stored terms.
  const order = await db.transaction(async (tx) => {
    const record = await tx.get("delegation");
    if (
      !record ||
      record.ticket !== input.ticket ||
      record.expires <= Date.now()
    )
      throw Error("Unavailable purchase");
    await tx.delete("delegation");
    return record;
  });
  const { offer, permission, expires } = order;
  const { host, limit } = offer;
  const stop = { status: "blocked" };
  const account = await call("get_account", {});
  if (permissionFor(account, host, offer.cents)?.id !== permission) return stop;
  const result = await prepareShop(offer, call, true);
  if (!result) return stop;
  const { c, o } = result;
  const { total, over, url } = checkoutResult(c, o, limit);
  if (over) return { status: "over_budget", total };
  if (c.status !== "ready_for_complete") return { status: "merchant", url };
  const rule = permissionFor(account, host, total);
  if (
    !rule ||
    rule.id !== permission ||
    !c.id ||
    c.messages?.some((m) => m.type === "error")
  )
    return stop;
  const cards =
    c.payment?.instruments?.filter(
      (m) => m.type === "shop_pay" && m.handler_id === "shop_pay" && m.id,
    ) ?? [];
  const chosen = rule.instrument_ids?.[0] ?? account.preferred_instrument_id;
  const matches = chosen ? cards.filter((m) => m.id === chosen) : cards;
  if (matches.length !== 1 || rule.instrument_ids?.length > 1) return stop;
  const key = JSON.stringify([host, c.id]);
  await db.transaction(async (tx) => {
    const auth = await tx.get("auth");
    if (
      !auth ||
      auth.expires <= Date.now() ||
      expires <= Date.now() ||
      (await tx.get(key))
    )
      throw Error("Checkout unavailable");
    await tx.put(key, { attempted: true });
  });
  const receipt = await submitOnce(
    call,
    host,
    c.id,
    { ...matches[0], selected: true },
    o,
    limit,
    url,
    { reviewer: "agent" },
  );
  return receipt.status === "completed" ? { ...receipt, total } : receipt;
}

// Separate from shopping. Never modify a permission or accept a recurring term.
export async function proposePermission(call, { limit }) {
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 9999999)
    throw Error("Invalid limit");
  const account = await call("get_account", {});
  if (
    !Array.isArray(account.spend_permissions) ||
    account.spend_permissions.length
  )
    return { status: "existing" };
  const intent = `I want Spendwing to pay for items I explicitly ask it to buy at any participating Shopify store so I can skip individual payment approvals. Use my preferred Shop card, up to USD ${(limit / 100).toFixed(2)} in total, with no renewal.`;
  const proposal = await call("create_spend_permission", {
    spend_permission: {
      currency: "USD",
      approval_limit: limit,
      context: { intent },
    },
  });
  const url = new URL(proposal.continue_url);
  if (
    proposal.status !== "pending" ||
    url.username ||
    url.password ||
    ![
      "https://shop.app",
      "https://accounts.shop.app",
      "https://shop.com",
      "https://pay.shopify.com",
    ].includes(url.origin)
  )
    throw Error("Unable to verify permission URL");
  return { status: "pending", url: proposal.continue_url };
}
