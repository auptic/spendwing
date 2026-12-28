import { research, payResearch, jobStatus } from "./mercator.mjs";
// Single-order USD budgets. Keep payment credentials inside Stripe's CLI.
import { createHash, randomUUID } from "node:crypto";
import {
  readFileSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";

export function check(ok, message) {
  if (!ok) throw new Error(message);
}
export function dollars(raw) {
  check(
    /^\d{1,6}(\.\d{1,2})?$/.test(raw) && Number(raw) > 0,
    "Use a positive USD budget with at most two decimal places.",
  );
  return Math.round(Number(raw) * 100);
}
const id = (value) =>
  typeof value === "string" &&
  /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,180}$/.test(value);
const money = (n) => Number.isSafeInteger(n) && n > 0;
const usd = (v) => typeof v === "string" && v.toUpperCase() === "USD";
const total = (o) => o.totals?.filter((t) => t.type === "total") ?? [];

export function options(data, limit) {
  return data.data
    .flatMap((p) => p.variants ?? [])
    .filter(
      (v) =>
        v.availability?.status === "in_stock" &&
        id(v.profile_id) &&
        id(v.merchant_sku) &&
        usd(v.price?.currency) &&
        money(v.price.amount) &&
        v.price.amount <= limit,
    )
    .map((v) => ({
      business: v.profile_id,
      sku: v.merchant_sku,
      merchant: v.merchant_name,
      name: v.title,
      cents: v.price.amount,
    }));
}

export function quote(c, o) {
  const line = c.line_items?.[0];
  const t = total(c);
  check(
    c.id === o.checkout &&
      c.status === "ready_for_complete" &&
      usd(c.currency) &&
      c.line_items?.length === 1 &&
      line?.quantity === 1 &&
      line.item?.id === o.sku &&
      !c.messages?.some((m) => m.type === "error"),
    "Checkout is not ready or the order changed.",
  );
  check(
    t.length === 1 && money(t[0].amount) && t[0].amount <= o.limit,
    "Missing or over-budget final USD total.",
  );
  const methods = c.fulfillment?.methods;
  check(
    methods?.length === 1 &&
      methods[0].type === "shipping" &&
      methods[0].groups?.length === 1,
    "Expected one shipping group.",
  );
  const m = methods[0],
    g = m.groups[0];
  check(
    id(m.selected_destination_id) &&
      id(g.selected_option_id) &&
      g.options?.some((x) => x.id === g.selected_option_id),
    "Select a valid saved address and delivery option.",
  );
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        line.item.id,
        line.item.title,
        line.item.price,
        c.totals,
        m.selected_destination_id,
        g.selected_option_id,
        g.options.find((x) => x.id === g.selected_option_id),
        m.destinations,
        c.buyer,
      ]),
    )
    .digest("hex");
  return { amount: t[0].amount, fingerprint };
}

function validateSpend(s, o) {
  check(
    id(s.id) &&
      (!o.spend || s.id === o.spend) &&
      s.amount === o.amount &&
      usd(s.currency) &&
      s.credential_type === "shared_payment_token" &&
      (!s.network_id || s.network_id === o.business) &&
      (!o.balance ||
        ((!s.payment_details || s.payment_details === o.balance) &&
          s.network_id === o.business &&
          !s.recurring)) &&
      !s.test,
    "Unexpected Link authorization. Stop and review in Link.",
  );
}
function summary(o, s) {
  const result = {
    checkout: o.checkout,
    business: o.business,
    sku: o.sku,
    limitCents: o.limit,
    totalCents: o.amount,
    phase: o.phase,
  };
  if (s) {
    result.linkStatus = s.status;
    if (
      s.status === "pending_approval" &&
      /^https:\/\/app\.link\.com\//.test(s.approval_url)
    )
      result.approval = s.approval_url;
  }
  return result;
}

// The lock is per checkout. Persist the submission fence BEFORE making the
// irreversible call. A timeout can only be reconciled by retrieving status.
export async function run(args, call, dir) {
  const [op, key, raw, sku] = args;
  if (op === "check") {
    const status = await call("auth", "status");
    if (status.authenticated !== true)
      return {
        authenticated: false,
        pending: status.pending === true,
        catalog: "unchecked",
        next: "Run node scripts/link.mjs connect",
      };
    try {
      const catalog = await call(
        "ucp",
        "catalog",
        "search",
        "--query",
        "headphones",
        "--limit",
        "1",
      );
      if (Array.isArray(catalog?.data))
        return { authenticated: true, catalog: "available" };
    } catch {
      // Never display raw gateway responses or infer eligibility from a network failure.
    }
    return {
      authenticated: true,
      catalog: "unconfirmed",
      next: "Check connectivity and Stripe UCP invitation access. Use merchant review links until verified.",
    };
  }
  if (op === "find") {
    const cap = dollars(raw);
    check(
      key && key.length <= 200 && !key.startsWith("-"),
      "Provide a product query.",
    );
    return options(
      await call(
        "ucp",
        "catalog",
        "search",
        "--query",
        key,
        "--currency",
        "usd",
        "--price-max",
        String(cap),
      ),
      cap,
    );
  }
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (op === "research") {
    const o = await research(call, key, dollars(raw));
    writeFileSync(join(dir, o.checkout + ".json"), JSON.stringify(o), {
      flag: "wx",
      mode: 0o600,
    });
    return {
      ...summary(o),
      service: "One Serper shopping search via Mercator",
      expires: o.expires,
    };
  }
  if (op === "prepare") {
    const limit = dollars(sku);
    check(id(key) && id(raw), "Use a seller and SKU from Link search.");
    const c = await call(
      "ucp",
      "checkout",
      "create",
      "--business",
      key,
      "--line-item",
      "id:" + raw + ",quantity:1",
    );
    check(id(c.id), "Invalid checkout.");
    const o = {
      business: key,
      sku: raw,
      limit,
      checkout: c.id,
      attempt: randomUUID(),
      phase: "draft",
      expires: Date.now() + 30 * 60 * 1000,
    };
    writeFileSync(join(dir, c.id + ".json"), JSON.stringify(o), {
      flag: "wx",
      mode: 0o600,
    });
    return review(c, o);
  }
  check(id(key), "Provide a saved checkout ID.");
  const path = join(dir, key + ".json");
  writeFileSync(path + ".lock", "", { flag: "wx", mode: 0o600 });
  try {
    const o = JSON.parse(readFileSync(path, "utf8"));
    check(
      o.checkout === key && id(o.business) && id(o.sku) && money(o.limit),
      "Invalid saved checkout.",
    );
    function save(phase) {
      o.phase = phase;
      writeFileSync(path + ".next", JSON.stringify(o), { mode: 0o600 });
      renameSync(path + ".next", path);
    }
    const get = () =>
      call("ucp", "checkout", "retrieve", key, "--business", o.business);
    const tool = o.kind === "research";
    if (op === "status" && tool)
      return { ...summary(o), job: o.job ? await jobStatus(o.job) : undefined };
    if (op === "status") {
      const c = await get();
      return { ...summary(o), merchantStatus: c.status };
    }
    check(
      Date.now() < o.expires,
      "Checkout expired. Check status before starting over.",
    );
    const c = tool ? null : await get();
    if (op === "ship" && !tool) {
      check(o.phase === "draft", "Shipping already locked.");
      const methods = c.fulfillment?.methods,
        m = methods?.[0],
        g = m?.groups?.[0];
      check(
        methods?.length === 1 &&
          m.type === "shipping" &&
          m.groups.length === 1 &&
          id(raw) &&
          g.options.some((x) => x.id === raw),
        "Invalid shipping option.",
      );
      return review(
        await call(
          "ucp",
          "checkout",
          "update",
          key,
          "--business",
          o.business,
          "--line-item",
          "id:" + o.sku + ",quantity:1",
          "--fulfillment",
          JSON.stringify({
            methods: [
              {
                id: m.id,
                type: m.type,
                groups: [{ id: g.id, selected_option_id: raw }],
              },
            ],
          }),
        ),
        o,
      );
    }
    if (op === "review") return tool ? summary(o) : review(c, o);
    const buy = op === "buy";
    if (buy) {
      check(
        !tool && o.phase === "draft" && raw === "policy" && args.length === 5,
        "Buy requires a fresh merchandise draft, policy, exact USD total and shipping ID.",
      );
      check(
        quote(c, o).amount === dollars(sku) &&
          c.fulfillment.methods[0].groups[0].selected_option_id === args[4],
        "Reviewed total or shipping changed.",
      );
    }
    check(buy || ["authorize", "finish"].includes(op), "Unknown command.");
    check(
      !["submitting", "completed", "job_created"].includes(o.phase),
      "Already submitted. Use status only.",
    );
    const q = tool ? { amount: o.amount } : quote(c, o);
    if (o.fingerprint)
      check(
        o.fingerprint === q.fingerprint && o.amount === q.amount,
        "Order changed. Payment stopped.",
      );
    if ((buy || op === "authorize") && !o.spend) {
      check(
        raw === "manual" || raw === "policy",
        "Choose manual or policy approval.",
      );
      check(!o.mode || o.mode === raw, "Cannot change approval mode.");
      const flags = ["--request-approval"];
      if (raw === "policy") {
        const policy = await call("approval-policy", "retrieve");
        const threshold = policy.rules?.find(
          (r) => r.action === "spend_request_create",
        )?.limits?.per_purchase;
        check(
          usd(threshold?.currency) &&
            money(threshold.amount) &&
            threshold.amount >= q.amount,
          "No sufficient Link approval policy for this client.",
        );
        const methods = await call("payment-methods", "list");
        const balance = (methods.data ?? methods).find(
          (m) =>
            m.type === "BALANCE" &&
            usd(m.balance_details?.available_balance?.currency) &&
            m.balance_details.available_balance.amount >= q.amount,
        );
        check(
          id(balance?.id) && (!o.balance || o.balance === balance.id),
          "Link balance unavailable or changed.",
        );
        o.balance = balance.id;
        flags.splice(
          0,
          1,
          "--payment-method-id",
          balance.id,
          "--use-approval-policy",
          "--no-request-approval",
        );
      }
      Object.assign(o, q, { mode: raw });
      save("requesting");
      const s = await call(
        "spend-request",
        "create",
        "--credential-type",
        "shared_payment_token",
        "--network-id",
        o.business,
        "--amount",
        String(q.amount),
        "--currency",
        "usd",
        "--idempotency-key",
        o.attempt,
        "--context",
        tool
          ? "Spendwing is requesting one Serper product research query through Mercator. This pays only for a single search, never for any physical item."
          : "Spendwing one-time purchase of one " +
              String(c.line_items[0].item.title).slice(0, 90) +
              " (" +
              o.sku +
              "), including shipping and taxes. Final total USD " +
              (q.amount / 100).toFixed(2) +
              " within the USD " +
              (o.limit / 100).toFixed(2) +
              " order budget.",
        ...flags,
      );
      validateSpend(s, o);
      o.spend = s.id;
      save("requested");
      if (!buy || s.status !== "approved") return summary(o, s);
    }
    check(id(o.spend), "Authorize this checkout first.");
    const s = await call("spend-request", "retrieve", o.spend);
    validateSpend(s, o);
    if ((!buy && op !== "finish") || s.status !== "approved")
      return summary(o, s);
    if (tool) {
      check(
        Date.now() < o.expires && o.amount <= o.limit,
        "Quote expired or over budget.",
      );
      save("submitting");
      o.job = await payResearch(call, o);
      save("job_created");
      return summary(o, s);
    }
    const latest = quote(await get(), o);
    check(
      latest.fingerprint === o.fingerprint &&
        latest.amount === o.amount &&
        Date.now() < o.expires,
      "Checkout changed or expired.",
    );
    save("submitting");
    await call(
      "ucp",
      "checkout",
      "complete",
      key,
      "--business",
      o.business,
      "--spend-request-id",
      o.spend,
    );
    const result = await get();
    if (result.id === key && result.status === "completed") save("completed");
    return { ...summary(o), merchantStatus: result.status };
  } finally {
    unlinkSync(path + ".lock");
  }
}

function review(c, o) {
  const m = c.fulfillment?.methods?.[0],
    g = m?.groups?.[0];
  return {
    ...summary(o),
    merchantStatus: c.status,
    product: c.line_items?.[0]?.item?.title,
    currency: c.currency,
    totalCents: total(c)[0]?.amount,
    shipping: g?.options?.map((x) => ({
      id: x.id,
      title: x.title,
      cents: total(x)[0]?.amount,
    })),
    selected: g?.selected_option_id,
  };
}
