import { catalog } from "../.agents/skills/spendwing-checkout/scripts/catalog.mjs";
export const stores = {
  JLab: "www.jlab.com",
  Skullcandy: "www.skullcandy.com",
};
export type Offer = {
  merchant: keyof typeof stores;
  category: "headphones" | "earbuds";
  name: string;
  cents: number;
  id: string;
  product: string;
  checkout: string;
};
export type Feed = { offers: Offer[]; unavailable: string[] };
export async function loadOffers(refresh = false): Promise<Feed> {
  const data: Feed & { currency: string } =
    location.hostname === "spendwing.joshwilliams-research.workers.dev"
      ? await fetch("/api/offers", { cache: "no-store" }).then(async (r) => {
          if (!r.ok) throw Error();
          return (await r.json()) as Feed & { currency: string };
        })
      : await catalog(refresh);
  if (data.unavailable?.length === 2) throw Error("Stores unavailable");
  if (
    data.currency !== "USD" ||
    !Array.isArray(data.offers) ||
    !Array.isArray(data.unavailable)
  )
    throw Error("Invalid catalog");
  for (const item of data.offers) {
    const host = stores[item.merchant];
    if (
      !Object.prototype.hasOwnProperty.call(stores, item.merchant) ||
      !/^\d+$/.test(item.id) ||
      item.checkout !== "https://" + host + "/cart/" + item.id + ":1" ||
      !item.product.startsWith("https://" + host + "/products/") ||
      !Number.isSafeInteger(item.cents) ||
      item.cents <= 0
    )
      throw Error("Invalid product");
  }
  return data;
}
export function amount(raw: string) {
  return /^\d{1,5}(\.\d{1,2})?$/.test(raw) ? Math.round(Number(raw) * 100) : 0;
}
export const sample = [
  { merchant: "Sound Supply", cents: 6900, arrival: "Friday", today: false },
  {
    merchant: "Express Audio",
    cents: 11900,
    arrival: "Today by 4 PM",
    today: true,
  },
  {
    merchant: "Local Audio",
    cents: 8900,
    arrival: "Today by 6 PM",
    today: true,
  },
];
export function compare(limit: number, tonight: boolean) {
  return sample
    .map((item) => ({
      ...item,
      reason:
        item.cents > limit
          ? "Over budget"
          : tonight && !item.today
            ? "Too late"
            : "",
    }))
    .sort(
      (a, b) => Number(!!a.reason) - Number(!!b.reason) || a.cents - b.cents,
    );
}
export function matches(feed: Feed, category: string, limit: number) {
  return feed.offers
    .filter((x) => x.category === category && x.cents <= limit)
    .sort((a, b) => a.cents - b.cents);
}
