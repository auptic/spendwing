import { catalog } from "./catalog.mjs";
const [category, limit] = process.argv.slice(2);
if (
  !["headphones", "earbuds"].includes(category) ||
  !/^\d{1,5}(\.\d{1,2})?$/.test(limit) ||
  Number(limit) <= 0
) {
  console.error("Usage: node shop.mjs headphones|earbuds maxItemPriceUSD");
  process.exit(1);
}
const site = "https://spendwing.joshwilliams-research.workers.dev/";
const { offers, unavailable } = await catalog(true);
const results = offers
  .filter(
    (o) =>
      o.category === category && o.cents <= Math.round(Number(limit) * 100),
  )
  .map((o) => ({
    merchant: o.merchant,
    name: o.name,
    itemPriceUSD: (o.cents / 100).toFixed(2),
    review:
      site +
      "#shop?" +
      new URLSearchParams({
        variant: o.id,
        merchant: o.merchant,
        category,
        limit,
        price: String(o.cents),
      }),
  }));
console.log(
  JSON.stringify(
    {
      status: "Review only. Shipping, tax and delivery unverified.",
      unavailable,
      results,
    },
    null,
    2,
  ),
);
