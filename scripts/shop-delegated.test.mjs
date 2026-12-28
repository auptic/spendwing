import { test, expect, vi } from "vitest";
import { normalize } from "../shop-catalog.mjs";
import { delegateOffer, buyForShopper } from "../shop-pay.mjs";

function setup() {
  const db = new Map([["auth", { expires: Date.now() + 60000 }]]);
  db.put = (key, v) => db.set(key, structuredClone(v));
  let queue = Promise.resolve();
  db.transaction = (fn) => {
    const result = queue.then(() => fn(db));
    queue = result.catch(() => {});
    return result;
  };
  const variant = {
    id: "gid://shopify/ProductVariant/45",
    title: "Travel bag",
    seller: {
      name: "Sample",
      id: "gid://shopify/Shop/1",
      domain: "sample.myshopify.com",
      url: "https://sample.example",
    },
    url: "https://sample.example/products/bag?variant=45",
    options: [],
    price: { currency: "USD", amount: 2500 },
    availability: { available: true },
  };
  const data = { products: [{ variants: [variant] }] };
  const offer = { ...normalize(data, 3000)[0], limit: 3000 };
  const rule = {
    id: "permission",
    status: "active",
    currency: "USD",
    allowance: { remaining: 3000 },
    per_purchase_limit: 3000,
    shops: [offer.host],
  };
  const account = {
    spend_permissions: [rule],
    preferred_instrument_id: "card",
  };
  const c = {
    id: "checkout",
    status: "ready_for_complete",
    currency: "USD",
    line_items: [{ quantity: 1, item: { id: variant.id, price: 2500 } }],
    totals: [{ type: "total", amount: 2700 }],
    continue_url: "https://sample.myshopify.com/cart/c/test",
    payment: {
      instruments: [
        {
          id: "card",
          type: "shop_pay",
          handler_id: "shop_pay",
          credential: { token: "hidden" },
        },
      ],
    },
  };
  const call = vi.fn(async (name) => {
    if (name === "get_account") return account;
    if (name === "lookup_catalog") return data;
    if (name === "create_checkout") return c;
    if (name === "complete_checkout")
      return { id: c.id, status: "completed", order: { id: "receipt" } };
    throw Error("unexpected operation");
  });
  const ticket = () => delegateOffer(db, call, offer);
  const buy = (t) => buyForShopper(db, call, t);
  const submissions = () =>
    call.mock.calls.filter(([n]) => n === "complete_checkout");
  return { db, rule, c, variant, account, call, ticket, buy, submissions };
}
test("one delegated order binds the selected item, uses agent review and returns the confirmed receipt", async () => {
  const { ticket, buy, call, submissions, db } = setup();
  const t = await ticket();
  expect(Object.keys(t)).toEqual(["ticket"]);
  const results = await Promise.allSettled([
    buy({ ...t, limit: 9000, id: "other" }),
    buy(t),
  ]);
  expect(
    results.filter((r) => r.status === "fulfilled").map((r) => r.value),
  ).toEqual([
    { status: "completed", orderId: "receipt", total: 2700, messages: [] },
  ]);
  expect(submissions()).toHaveLength(1);
  const create = call.mock.calls.find(([n]) => n === "create_checkout")[1]
    .checkout;
  expect(create.context.reviewer).toBe("agent");
  expect(create.context.intent).toContain("USD 30.00");
  expect(submissions()[0][1].checkout).toMatchObject({
    context: { reviewer: "agent" },
    payment: { instruments: [{ id: "card", selected: true }] },
  });
  expect(JSON.stringify([...db.values()])).not.toContain("hidden");
});
test.each(["inactive", "wrong store", "wrong currency", "low allowance"])(
  "no buy ticket for %s",
  async (reason) => {
    const { rule, ticket } = setup();
    if (reason === "inactive") rule.status = "pending";
    if (reason === "wrong store") rule.shops = ["other.example"];
    if (reason === "wrong currency") rule.currency = "CAD";
    if (reason === "low allowance") rule.allowance.remaining = 200;
    expect(await ticket()).toEqual({});
  },
);
test.each([
  "expired",
  "changed",
  "revoked",
  "over",
  "card",
  "escalation",
  "tax",
  "disconnect",
])("no submission when %s", async (reason) => {
  const { rule, ticket, buy, c, db, submissions, variant, account } = setup();
  const t = await ticket();
  if (reason === "expired") db.get("delegation").expires = 0;
  if (reason === "changed") variant.price.amount++;
  if (reason === "revoked") rule.status = "revoked";
  if (reason === "over") c.totals[0].amount = 3001;
  if (reason === "card") account.preferred_instrument_id = "unknown";
  if (reason === "escalation") c.status = "requires_escalation";
  if (reason === "tax") rule.allowance.remaining = 2600;
  if (reason === "disconnect") db.delete("auth");
  const result = await buy(t).catch(() => ({ status: "rejected" }));
  expect(result.status).toBe(
    ["expired", "disconnect"].includes(reason)
      ? "rejected"
      : reason === "escalation"
        ? "merchant"
        : reason === "over"
          ? "over_budget"
          : "blocked",
  );
  expect(submissions()).toHaveLength(0);
});

test("new permission requests a fixed USD cap and cannot charge or replace an existing permission", async () => {
  const { proposePermission } = await import("../shop-pay.mjs");
  const calls = [];
  const call = async (name, args) => {
    calls.push([name, args]);
    return name === "get_account"
      ? { spend_permissions: [] }
      : { status: "pending", continue_url: "https://shop.app/approve" };
  };
  expect(await proposePermission(call, { limit: 4200 })).toEqual({
    status: "pending",
    url: "https://shop.app/approve",
  });
  expect(calls.map(([name]) => name)).toEqual([
    "get_account",
    "create_spend_permission",
  ]);
  expect(calls[1][1].spend_permission).toEqual({
    currency: "USD",
    approval_limit: 4200,
    context: { intent: expect.stringContaining("42.00") },
  });
  const { call: existing } = setup();
  expect(await proposePermission(existing, { limit: 5000 })).toEqual({
    status: "existing",
  });
  expect(existing).toHaveBeenCalledTimes(1);
  await expect(proposePermission(call, { limit: -1 })).rejects.toThrow();
});
