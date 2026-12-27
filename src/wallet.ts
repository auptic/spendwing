import tools from "../.agents/skills/spendwing-checkout/scripts/products.json";
export const products = {
  notebook: { vendor: "Paper & Pine", item: "Linen notebook", cents: 1800 },
  coffee: { vendor: "Sunday Roast", item: "House blend · 12 oz", cents: 1600 },
  ...tools,
};
export type SKU = keyof typeof products;
export const methods = [
  "Visa •••• 0284",
  "Mastercard •••• 4444",
  "Checking •••• 6789",
];
export const addresses = [
  "Home · 12 Sample Lane, Portland, OR 97205",
  "Work · 8 Demo Way, Seattle, WA 98101",
];
export const isTool = (s: SKU) => Object.keys(tools).includes(s);
export type Decision = {
  sku: SKU;
  id: string;
  approved: boolean;
  method?: number;
  address?: number;
  automatic?: boolean;
  at?: number;
  virtual?: string;
};
export type Grant = { sku: SKU; left: number; method: number };
export type Wallet = {
  limit: number;
  history: Decision[];
  cards?: number[];
  places?: number[];
  grant?: Grant | null;
};
export const empty: Wallet = { limit: 2500, history: [] };
export const money = (n: number) => "$" + (n / 100).toFixed(2);
export type Change =
  | Decision
  | { tasks: string[]; sku: SKU }
  | { limit: number }
  | { cards: number[]; places: number[] }
  | { grant: { sku: SKU; left: number } | null };
export function evaluate(w: Wallet, sku: SKU, id: string) {
  const remaining =
    10000 -
    w.history.reduce(
      (sum, d) => sum + (d.approved ? products[d.sku].cents : 0),
      0,
    );
  const previous = w.history.find((d) => d.id === id);
  const cost = products[sku].cents;
  const blocked = previous
    ? "Already reviewed"
    : isTool(sku) && cost > w.limit
      ? "Above your agent purchase limit"
      : cost > remaining
        ? "Over the remaining demo balance"
        : "";
  return { remaining, blocked, previous };
}
export function decide(w: Wallet, d: Decision, now = Date.now()) {
  const { blocked } = evaluate(w, d.sku, d.id);
  if (
    w.history.length >= 1000 ||
    !d.id ||
    w.history.some((r) => r.id === d.id) ||
    (blocked && d.approved)
  )
    return w;
  const grant = w.grant;
  const cost = products[d.sku].cents;
  if (
    d.automatic &&
    (!grant ||
      grant.sku !== d.sku ||
      grant.left < cost ||
      !d.approved ||
      grant.method !== w.cards?.[0])
  )
    return w;
  const next: Decision = {
    sku: d.sku,
    id: d.id,
    approved: d.approved,
    at: now,
    automatic: !!d.automatic,
  };
  if (d.approved) {
    next.method = w.cards?.[0] ?? 0;
    if (!isTool(d.sku)) next.address = w.places?.[0] ?? 0;
    else next.virtual = String(7000 + w.history.length);
  }
  return {
    ...w,
    history: [...w.history, next],
    grant:
      d.automatic && grant
        ? { ...grant, left: grant.left - cost }
        : (grant ?? null),
  };
}
function valid(values: number[], max: number) {
  return (
    values.length > 0 &&
    values.length <= max &&
    new Set(values).size === values.length &&
    values.every((v) => Number.isInteger(v) && v >= 0 && v < max)
  );
}
export function apply(w: Wallet, c: Change, now = Date.now()): Wallet {
  if ("cards" in c) {
    if (!valid(c.cards, methods.length) || !valid(c.places, addresses.length))
      return w;
    return {
      ...w,
      cards: c.cards,
      places: c.places,
      grant: c.cards[0] === w.cards?.[0] ? (w.grant ?? null) : null,
    };
  }
  if (!w.cards?.length || !w.places?.length) return w;
  if ("tasks" in c) {
    if (
      !c.tasks.length ||
      c.tasks.length > 12 ||
      c.tasks.some((id) => !/^[a-f0-9-]{36}$/.test(id))
    )
      return w;
    // Reject the entire batch if any task is unaffordable, stale or repeated.
    let current = w;
    for (const id of c.tasks) {
      const next = decide(
        current,
        { id, sku: c.sku, approved: true, automatic: true },
        now,
      );
      if (current === next) return w;
      current = next;
    }
    return current;
  }
  if ("limit" in c)
    return [1000, 2500, 5000].includes(c.limit)
      ? { ...w, limit: c.limit, grant: null }
      : w;
  if ("grant" in c) {
    const g = c.grant;
    if (!g) return { ...w, grant: null };
    const cost = products[g.sku].cents;
    if (
      !isTool(g.sku) ||
      cost > w.limit ||
      !Number.isInteger(g.left) ||
      g.left < cost ||
      g.left > evaluate(w, g.sku, "").remaining
    )
      return w;
    return { ...w, grant: { ...g, method: w.cards[0] } };
  }
  return decide(w, c, now);
}
