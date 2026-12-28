import { test, expect, vi } from "vitest";
import { checkoutResult, GuestCart, shopify } from "../shopify.mjs";
const offer = { merchant: "JLab", id: "123", cents: 3999 };
function sample() {
  return {
    status: "requires_escalation",
    currency: "USD",
    line_items: [
      {
        quantity: 1,
        item: { price: 3999, id: "gid://shopify/ProductVariant/123" },
      },
    ],
    totals: [
      { type: "total", amount: 4259 },
      { type: "tax", amount: 260 },
    ],
    continue_url: "https://jlabgrabbag.myshopify.com/cart/example",
  };
}
test("merchant handoff withheld above budget and unknown shipping stays unknown", () => {
  expect(checkoutResult(sample(), offer, 4258)).toEqual({
    total: 4259,
    tax: 260,
    shipping: null,
    over: true,
  });
  expect(checkoutResult(sample(), offer, 4259).url).toBe(sample().continue_url);
});
test("rejects price, item, quantity, currency, destination and total changes", () => {
  for (const change of [
    (c) => c.line_items[0].quantity++,
    (c) => (c.line_items[0].item.id += "7"),
    (c) => c.line_items[0].item.price++,
    (c) => (c.currency = "EUR"),
    (c) => (c.continue_url = "https://example.com/cart/1"),
    (c) => c.totals.push(c.totals[0]),
    (c) => (c.totals[0].amount = 1),
  ]) {
    const c = sample();
    change(c);
    expect(() => checkoutResult(c, offer, 10000)).toThrow();
  }
});
test("agent estimates expire, bind to one selection and open once", async () => {
  const data = new Map();
  const server = new GuestCart({
    storage: {
      get: (k) => data.get(k),
      put: (k, v) => data.set(k, v),
      delete: (k) => data.delete(k),
      setAlarm: vi.fn(),
    },
  });
  const send = (method, review) =>
    server.fetch(
      new Request("https://example.com", {
        method,
        body: JSON.stringify({ review, quote: { total: 4259 } }),
      }),
    );
  await send("PUT", "first");
  expect((await send("POST", "different")).status).toBe(410);
  const responses = await Promise.all([
    send("POST", "first"),
    send("POST", "first"),
  ]);
  expect(responses.map((r) => r.status).sort()).toEqual([200, 410]);
  await send("PUT", "first");
  data.get("draft").until = 0;
  expect((await send("POST", "first")).status).toBe(410);
});
test("agent cannot submit purchases or make cross-site checkout requests", async () => {
  const call = (path, body, origin) =>
    shopify(
      new Request("https://example.com/" + path, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(origin ? { origin } : {}),
        },
        body: JSON.stringify(body),
      }),
      { SHOP_LIMIT: { limit: async () => ({ success: true }) } },
    );
  const rpc = async (method, params) =>
    (await call("mcp", { jsonrpc: "2.0", id: 1, method, params })).json();
  expect((await rpc("tools/list")).result.tools.map((x) => x.name)).toEqual([
    "compare_offers",
    "prepare_checkout",
  ]);
  expect(
    (await rpc("tools/call", { name: "complete_checkout" })).error,
  ).toBeTruthy();
  expect((await call("api/checkout", {}, "https://other.example")).status).toBe(
    403,
  );
});
