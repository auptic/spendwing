// Public storefronts only. Send no cookies, referrer or budget.
const stores = [
  ["JLab", "www.jlab.com"],
  ["Skullcandy", "www.skullcandy.com"],
];

export function offersFrom(text, merchant, host) {
  // Some Shopify variant IDs exceed Number.MAX_SAFE_INTEGER.
  const { products } = JSON.parse(
    text.replace(/"id"\s*:\s*(\d+)(?=\s*[,}])/g, '"id":"$1"'),
  );
  if (!Array.isArray(products)) throw Error("Missing catalog");
  const results = [];
  for (const p of products) {
    const category = /headphones/i.test(p.product_type)
      ? "headphones"
      : /earbuds/i.test(p.product_type)
        ? "earbuds"
        : null;
    if (
      !category ||
      !/\bANC\b|noise.can[cs]el/i.test(p.title) ||
      /kids|jbu[d]+ies|bundle|gift set|refurb|replacement|renewed|case only/i.test(
        p.title,
      ) ||
      !/^[a-z0-9-]+$/.test(p.handle)
    )
      continue;
    for (const v of p.variants) {
      if (!v.available || !/^\d+$/.test(v.id) || !/^\d+\.\d{2}$/.test(v.price))
        continue;
      const cents = Number(v.price.replace(".", ""));
      if (!Number.isSafeInteger(cents) || cents <= 0) continue;
      results.push({
        category,
        merchant,
        name:
          p.title +
          (v.title && v.title !== "Default Title" && !p.title.endsWith(v.title) ? " · " + v.title : ""),
        cents,
        id: v.id,
        product:
          "https://" + host + "/products/" + p.handle + "?variant=" + v.id,
        checkout: "https://" + host + "/cart/" + v.id + ":1",
      });
    }
  }
  return results;
}

export async function catalog(refresh = false) {
  const feeds = await Promise.allSettled(
    stores.map(async ([merchant, host]) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      try {
        const res = await fetch(
          "https://" + host + "/products.json?limit=250",
          {
            redirect: "error",
            credentials: "omit",
            referrerPolicy: "no-referrer",
            cache: refresh ? "no-store" : "default",
            signal: controller.signal,
          },
        );
        if (!res.ok) throw Error("HTTP " + res.status);
        return offersFrom(await res.text(), merchant, host);
      } finally {
        clearTimeout(timer);
      }
    }),
  );
  const unavailable = stores
    .filter((_, i) => feeds[i].status === "rejected")
    .map((x) => x[0]);
  const offers = feeds
    .flatMap((f) => (f.status === "fulfilled" ? f.value : []))
    .sort((a, b) => a.cents - b.cents);
  if (unavailable.length === stores.length) throw Error("Stores unavailable");
  return { currency: "USD", offers, unavailable };
}
