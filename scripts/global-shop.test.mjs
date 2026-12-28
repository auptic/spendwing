import { test, expect, vi } from "vitest";
import { normalize, searchShop, prepareShop } from "../shop-catalog.mjs";
import { checkoutResult } from "../shopify.mjs";
import { answer } from "../concierge.mjs";
const variant = {
  id: "gid://shopify/ProductVariant/345",
  title: "Weekend bag",
  seller: {
    name: "Sample",
    id: "gid://shopify/Shop/123",
    domain: "sample.myshopify.com",
    url: "https://sample.example",
  },
  url: "https://sample.example/products/weekend?variant=345",
  options: [{ name: "Color", label: "Red" }],
  price: { currency: "USD", amount: 2500 },
  availability: { available: true },
};
const data = (v = variant) => ({ products: [{ variants: [v] }] });
test("Shop catalog excludes invalid prices, sold out variants and mismatched URLs", async () => {
  const call = vi.fn(async () => data());
  const [item] = await searchShop("weekend bag", 2500, call);
  expect(item.options).toBe("Color: Red");
  expect(call.mock.calls[0][1].catalog.filters.price.max).toBe(2500);
  expect(normalize(data(), 2499)).toEqual([]);
  for (const patch of [
    { price: { amount: 100, currency: "EUR" } },
    { availability: { available: false } },
    { url: "https://other.example/products/a?variant=345" },
    { url: "https://sample.example/products/a?variant=999" },
  ])
    expect(normalize(data({ ...variant, ...patch }), 5000)).toEqual([]);
});
test("fresh lookup binds seller, variant options, domain and price before unpaid checkout", async () => {
  const item = { ...normalize(data(), 3000)[0], limit: 3000 };
  const c = {
    status: "requires_escalation",
    currency: "USD",
    line_items: [{ quantity: 1, item: { id: variant.id, price: 2500 } }],
    totals: [{ type: "total", amount: 2700 }],
    continue_url: "https://sample.myshopify.com/cart/c/test",
  };
  const call = vi.fn(async (name) => (name === "lookup_catalog" ? data() : c));
  for (const changed of [
    { merchant: "fake" },
    { options: "Color: Blue" },
    { cents: 1 },
    { host: "other.example" },
    { domain: "other.myshopify.com" },
  ])
    expect(await prepareShop({ ...item, ...changed }, call)).toBeNull();
  expect(call.mock.calls.every(([n]) => n === "lookup_catalog")).toBe(true);
  const result = await prepareShop(item, call);
  expect(call.mock.calls.at(-1)[1].checkout.context.reviewer).toBe("human");
  expect(checkoutResult(result.c, result.o, item.limit).total).toBe(2700);
  expect(checkoutResult(c, item, 2600).url).toBeUndefined();
  expect(() =>
    checkoutResult(
      { ...c, continue_url: "https://other.myshopify.com/cart/c/test" },
      item,
      3000,
    ),
  ).toThrow();
});
test("catalog searches keep size separate from price and retain follow-up cap", async () => {
  const search = vi.fn(async () => normalize(data(), 5000));
  const parse = async () => ({
    category: "catalog",
    action: "compare",
    budget: 999,
    query: "size 10 shoes",
  });
  const r = await answer(
    { message: "Find size 10 shoes under $80" },
    parse,
    undefined,
    search,
  );
  expect(search).toHaveBeenCalledWith("size 10 shoes", 8000);
  expect(
    (
      await answer(
        { message: "Show black ones instead", prior: r.filters },
        parse,
        undefined,
        search,
      )
    ).filters.budget,
  ).toBe(80);
});
test("a concrete search survives a stale unknown category", async () => {
  const search = vi.fn(async () => normalize(data(), 5000));
  await answer(
    { message: "Find a travel backpack under $100" },
    async () => ({
      category: "unknown",
      query: "travel backpack",
      action: "compare",
    }),
    undefined,
    search,
  );
  expect(search).toHaveBeenCalledWith("travel backpack", 10000);
});
test("exclude adjacent sizes, color mismatches and wrong capacities", async () => {
  const { fits } = await import("../shop-catalog.mjs");
  const shoe = (options) =>
    fits("black running shoes size 10", { name: "Runner 10", options });
  expect(shoe("Color: Black · Shoe size: 8.5")).toBe(false);
  expect(shoe("Color: Black · Shoe size: US 10.5")).toBe(false);
  expect(shoe("Color: Green · Shoe size: 10")).toBe(false);
  expect(shoe("Color: Black · Numeric shoe size: US 10")).toBe(true);
  expect(fits("32 oz bottle", { name: "Bottle", options: "Size: 24 oz" })).toBe(
    false,
  );
});
