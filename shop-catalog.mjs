// Public search uses no credentials. Only a session-bound server call supplies a token.
const protocol = "2026-07-28";
const context = { address_country: "US", currency: "USD" };
export async function shop(name, args, token) {
  const r = await fetch("https://mcp.shop.com/", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
      Accept: "application/json, text/event-stream",
      "MCP-Protocol-Version": protocol,
      "Mcp-Method": "tools/call",
      "Mcp-Name": name,
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name,
        arguments: args,
        _meta: {
          "io.modelcontextprotocol/protocolVersion": protocol,
          "io.modelcontextprotocol/clientCapabilities": {},
        },
      },
    }),
  });
  if (!r.ok) throw Error("Shop unavailable");
  const result = (await r.json()).result;
  if (result?.isError || !result?.structuredContent)
    throw Error("Shop could not verify the request");
  return result.structuredContent;
}
const safe = (s) =>
  typeof s === "string" &&
  s.trim().length > 0 &&
  s.length <= 300 &&
  !/[<>\x00-\x1f]/.test(s);
export function validQuery(s) {
  return safe(s) && s.length <= 120 && !/https?:|@|(?:\d[ -]?){9}/i.test(s);
}
export function normalize(data, cap) {
  const offers = [];
  for (const product of data.products ?? []) {
    for (const v of product.variants ?? []) {
      const id = v.id?.match(/^gid:\/\/shopify\/ProductVariant\/(\d+)$/)?.[1];
      const seller = v.seller;
      if (
        !id ||
        !safe(seller?.name) ||
        !/^gid:\/\/shopify\/Shop\/\d+$/.test(seller.id) ||
        !safe(v.title) ||
        !/^[-a-z0-9]+\.myshopify\.com$/.test(seller.domain) ||
        v.availability?.available !== true ||
        v.price?.currency !== "USD" ||
        !Number.isSafeInteger(v.price.amount) ||
        v.price.amount <= 0 ||
        v.price.amount > cap
      )
        continue;
      try {
        const store = new URL(seller.url),
          url = new URL(v.url);
        if (
          store.protocol !== "https:" ||
          store.port ||
          store.username ||
          store.password ||
          url.origin !== store.origin ||
          url.username ||
          url.password ||
          !url.pathname.startsWith("/products/") ||
          url.searchParams.get("variant") !== id
        )
          continue;
        const image = v.media?.find(
          (m) =>
            m.type === "image" && m.url?.startsWith("https://cdn.shopify.com/"),
        )?.url;
        const options = (v.options ?? [])
          .filter(
            (x) => safe(x.name) && safe(x.label) && x.label !== "Default Title",
          )
          .map((x) => x.name + ": " + x.label)
          .sort()
          .join(" · ");
        offers.push({
          id,
          merchant: seller.name,
          storeId: seller.id,
          domain: seller.domain,
          host: store.hostname,
          name: v.title,
          options,
          image,
          product: v.url,
          cents: v.price.amount,
          category: "catalog",
        });
      } catch {
        continue;
      }
    }
  }
  return offers;
}
// Catalog search can return alternatives. Check explicit variant constraints
// against the actual offer before presenting it as an option.
export function fits(query, o) {
  const text = (o.name + " " + o.options).toLowerCase();
  const color = query.match(
    /\b(black|white|red|blue|green|gray|grey|purple|pink|yellow|beige|orange)\b/i,
  )?.[1];
  if (
    color &&
    !new RegExp("\\b" + color.replace(/gr[ae]y/i, "gr[ae]y") + "\\b", "i").test(
      text,
    )
  )
    return false;
  const size = query
    .match(
      /\bsize\s*:?\s*(?:US\s*)?(\d+(?:\.\d+)?|xxl|xl|xs|s|m|l|small|medium|large)\b/i,
    )?.[1]
    ?.toLowerCase();
  if (size) {
    const labels = o.options
      .toLowerCase()
      .split(" · ")
      .filter((s) => s.split(":")[0].includes("size"))
      .map((s) => s.split(":")[1] ?? "");
    const match = {
      small: "s",
      medium: "m",
      large: "l",
      s: "small",
      m: "medium",
      l: "large",
    }[size];
    if (
      !labels.some(
        (label) =>
          !(/\b(uk|eu)\b/.test(label) && !/\bus\b/.test(label)) &&
          label
            .match(/\d+(?:\.\d+)?|[a-z]+/g)
            ?.some((v) => v === size || v === match),
      )
    )
      return false;
  }
  const capacity = query.match(
    /\b(\d+(?:\.\d+)?)\s*(oz|ml|liters?|l|gb|tb)\b/i,
  );
  if (capacity) {
    const unit = capacity[2].replace(/^liters?$/i, "l").toLowerCase();
    if (
      ![
        ...text.matchAll(/\b(\d+(?:\.\d+)?)\s*(oz|ml|liters?|l|gb|tb)\b/g),
      ].some(
        (m) => m[1] === capacity[1] && m[2].replace(/^liters?$/, "l") === unit,
      )
    )
      return false;
  }
  return true;
}
export async function searchShop(query, cap, call = shop) {
  if (
    !validQuery(query) ||
    !Number.isSafeInteger(cap) ||
    cap < 1 ||
    cap > 9999999
  )
    throw Error("Invalid product search");
  const data = await call("search_catalog", {
    catalog: {
      query,
      context,
      filters: { available: true, price: { max: cap } },
      pagination: { limit: 10 },
    },
  });
  const results = normalize(data, cap).filter((o) => fits(query, o));
  // Prefer different sellers while retaining Shopify's relevance ranking.
  const seen = new Set(),
    picks = [];
  for (const o of results) {
    if (!seen.has(o.storeId)) {
      picks.push(o);
      seen.add(o.storeId);
    }
  }
  for (const o of results) if (!picks.some((x) => x.id === o.id)) picks.push(o);
  return picks.slice(0, 4);
}
export async function lookupShop(id, cap, call = shop) {
  if (typeof id !== "string" || !/^\d{1,22}$/.test(id))
    throw Error("Invalid variant");
  const data = await call("lookup_catalog", {
    catalog: { context, ids: ["gid://shopify/ProductVariant/" + id] },
  });
  return normalize(data, cap).find((x) => x.id === id);
}
export async function prepareShop(input, call = shop, agent = false) {
  const { id, limit } = input;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 9999999)
    throw Error("Invalid budget");
  const o = await lookupShop(id, limit, call);
  if (
    !o ||
    ["merchant", "storeId", "host", "domain", "name", "options", "cents"].some(
      (k) => input[k] !== o[k],
    )
  )
    return null;
  let review = { reviewer: "human" };
  if (agent) {
    const intent = `Buy one ${o.name} ${o.options} from ${o.merchant} for me. The listed price is USD ${(o.cents / 100).toFixed(2)}. I want Spendwing to order this selection using my saved Shop details for a total of at most USD ${(limit / 100).toFixed(2)} including shipping and tax.`;
    if (intent.length > 500 || /https?:|www\.|@|(?:\d[ -]?){9}/i.test(intent))
      return null;
    review = { reviewer: "agent", intent };
  }
  const c = await call("create_checkout", {
    shop: o.host,
    checkout: {
      context: { ...context, ...review },
      line_items: [
        { quantity: 1, item: { id: "gid://shopify/ProductVariant/" + id } },
      ],
    },
  });
  return { c, o };
}
