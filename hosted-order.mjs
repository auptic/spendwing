import {
  options,
  quote,
  dollars,
  check,
} from "./.agents/skills/spendwing-checkout/scripts/link-order.mjs";

// Use only the shopper's existing policy and a funded USD balance.
async function policyBalance(client, amount) {
  const policy = await client.approvalPolicy.retrieve();
  const rule = policy.rules.find((r) => r.action === "spend_request_create");
  const covers = (value) =>
    value?.currency?.toLowerCase() === "usd" &&
    Number.isSafeInteger(value.amount) &&
    value.amount >= amount;
  if (!covers(rule?.limits?.per_purchase)) return;
  const methods = await client.paymentMethods.list();
  return methods.find(
    (m) =>
      m.type === "BALANCE" &&
      m.id &&
      covers(m.balance_details?.available_balance) &&
      (!rule.allowed_payment_methods ||
        rule.allowed_payment_methods.includes(m.type) ||
        rule.allowed_payment_methods.includes(m.id)),
  )?.id;
}

// Only the payment provider is substituted in practice mode.
export async function shop(client, db, input, practice, delegated = false) {
  const { op } = input,
    api = client.ucp;
  const o = await db.get("order");
  const save = async (order) => {
    await db.put("order", order);
    await db.sync();
  };
  const view = (order) => ({
    phase: order.phase,
    delegated: order.delegated,
    blocked: order.blocked,
    name: order.name,
    merchant: order.merchant,
    amount: order.amount,
    limit: order.limit,
    shipping: order.shipping,
    checkout: order.checkout,
    approval: order.approval,
  });
  if (op === "status" && !o) return {};
  if (
    op === "reset" &&
    (practice ||
      !o ||
      ["draft", "completed", "denied", "not_approved"].includes(o.phase))
  ) {
    await db.delete("order");
    return {};
  }
  if (op === "search" && !o) {
    const limit = dollars(input.budget);
    check(["headphones", "earbuds"].includes(input.query), "Invalid query");
    const offers = options(
      await api.searchCatalog({
        query: input.query,
        currency: "usd",
        price_max: limit,
        limit: 12,
      }),
      limit,
    )
      .slice(0, 12)
      .map((v) => ({
        ...v,
        key: crypto.randomUUID(),
        limit,
        validUntil: Date.now() + 300000,
      }));
    await db.put("offers", offers);
    return { offers };
  }
  const params = { business: o?.business };
  if (op === "buy" && !o) {
    // Only the server-held offer can supply the merchant, SKU and ceiling.
    const item = (await db.get("offers"))?.find((v) => v.key === input.key);
    check(
      delegated &&
        item &&
        item.validUntil > Date.now() &&
        input.limit === item.limit,
      "Offer unavailable",
    );
    const prepared = await shop(
      client,
      db,
      { op: "prepare", key: item.key },
      practice,
    );
    const order = await db.get("order");
    if (
      !prepared.amount ||
      !item.name ||
      !item.merchant ||
      order.actualTitle !== item.name ||
      order.price !== item.cents
    ) {
      order.blocked = "quote";
      await save(order);
      return view(order);
    }
    order.balance = await policyBalance(client, order.amount);
    if (!order.balance) {
      order.blocked = "policy";
      await save(order);
      return view(order);
    }
    order.delegated = true;
    order.expires = Math.min(order.expires, item.validUntil);
    await save(order);
    const pending = await shop(
      client,
      db,
      {
        op: "authorize",
        checkout: order.checkout,
        revision: order.revision,
      },
      practice,
      true,
    );
    if (pending.phase !== "pending") return pending;
    return shop(
      client,
      db,
      { op: "finish", checkout: order.checkout },
      practice,
      true,
    );
  }
  if (op === "prepare" && !o) {
    const item = (await db.get("offers"))?.find((v) => v.key === input.key);
    check(item, "Search again");
    const c = await api.createCheckout({
      business: item.business,
      line_items: [{ id: item.sku, quantity: 1 }],
    });
    check(
      /^[\w.-]{1,180}$/.test(c.id) && c.line_items?.[0]?.item?.id === item.sku,
      "Item changed",
    );
    const next = {
      ...item,
      checkout: c.id,
      phase: "draft",
      expires: Date.now() + 1800000,
      attempt: crypto.randomUUID(),
    };
    await db.delete("offers");
    return draft(c, next);
  }
  async function draft(c, next) {
    const group = c.fulfillment?.methods?.[0]?.groups?.[0];
    next.shipping = (group?.options ?? []).map((x) => ({
      id: x.id,
      title: x.title || x.id,
      cents: x.totals?.find((t) => t.type === "total")?.amount,
      selected: x.id === group.selected_option_id,
    }));
    next.actualTitle = c.line_items?.[0]?.item?.title;
    next.price = c.line_items?.[0]?.item?.price;
    next.name = c.line_items?.[0]?.item?.title || next.name;
    delete next.fingerprint;
    delete next.amount;
    try {
      Object.assign(next, quote(c, next));
    } catch {
      /* incomplete or over cap */
    }
    next.revision = crypto.randomUUID();
    await save(next);
    return { ...view(next), revision: next.revision };
  }
  check(
    o && (op === "status" || input.checkout === o.checkout),
    "Unknown order",
  );
  const get = () => api.retrieveCheckout(o.checkout, params);
  if (o.phase === "submitting" && op === "status") {
    const result = await get();
    if (result.id === o.checkout && result.status === "completed") {
      o.phase = "completed";
      await save(o);
    }
  }
  if (op === "status") return { ...view(o), revision: o.revision };
  check(!o.blocked && Date.now() < o.expires, "Expired or blocked");
  if (o.delegated) check(delegated && op !== "ship", "Delegation unavailable");
  if (o.phase === "draft" && op === "ship" && input.revision === o.revision) {
    const m = (await get()).fulfillment.methods[0],
      g = m.groups[0];
    check(
      g.options.some((x) => x.id === input.option),
      "Invalid shipping",
    );
    return draft(
      await api.updateCheckout(o.checkout, {
        ...params,
        line_items: [{ id: o.sku, quantity: 1 }],
        fulfillment: {
          methods: [
            {
              id: m.id,
              type: "shipping",
              groups: [{ id: g.id, selected_option_id: input.option }],
            },
          ],
        },
      }),
      o,
    );
  }
  const verify = async () => {
    const q = quote(await get(), o);
    check(
      q.fingerprint === o.fingerprint &&
        q.amount === o.amount &&
        Date.now() < o.expires,
      "Checkout changed",
    );
  };
  if (
    op === "authorize" &&
    o.phase === "draft" &&
    o.fingerprint &&
    input.revision === o.revision
  ) {
    await verify();
    o.phase = "requesting";
    await save(o);
    const s = await client.spendRequests.create({
      idempotency_key: o.attempt,
      credential_type: "shared_payment_token",
      network_id: o.business,
      amount: o.amount,
      currency: "usd",
      ...(o.delegated
        ? {
            request_approval: false,
            use_approval_policy: true,
            payment_details: o.balance,
          }
        : { request_approval: true }),
      context:
        "Spendwing requests one purchase including taxes and shipping within your approved one-order budget. Item: " +
        String(o.name).slice(0, 80) +
        " at " +
        o.merchant +
        " for USD " +
        (o.amount / 100).toFixed(2),
    });
    validate(s);
    o.spend = s.id;
    o.phase =
      o.delegated && s.status !== "approved" ? "not_approved" : "pending";
    if (
      !o.delegated &&
      s.status === "pending_approval" &&
      typeof s.approval_url === "string" &&
      new URL(s.approval_url).origin === "https://app.link.com"
    )
      o.approval = s.approval_url;
    await save(o);
    return view(o);
  }
  function validate(s) {
    check(
      s?.id &&
        (!o.spend || s.id === o.spend) &&
        s.amount === o.amount &&
        s.currency?.toLowerCase() === "usd" &&
        s.credential_type === "shared_payment_token" &&
        (!s.network_id || s.network_id === o.business) &&
        (!o.delegated ||
          (s.network_id === o.business &&
            (!s.payment_details || s.payment_details === o.balance) &&
            !s.recurring)) &&
        !s.test,
      "Authorization mismatch",
    );
  }
  check(op === "finish" && o.phase === "pending", "Check status");
  const s = await client.spendRequests.retrieve(o.spend);
  validate(s);
  if (s.status !== "approved") {
    if (
      o.delegated ||
      ["denied", "declined", "expired", "canceled"].includes(s.status)
    ) {
      o.phase = o.delegated ? "not_approved" : "denied";
      delete o.approval;
      await save(o);
    }
    return view(o);
  }
  await verify();
  o.phase = "submitting";
  delete o.approval;
  await save(o);
  await api.completeCheckout(o.checkout, {
    ...params,
    spend_request_id: o.spend,
  });
  const result = await get();
  if (result.id === o.checkout && result.status === "completed") {
    o.phase = "completed";
    await save(o);
  }
  return view(o);
}
