import { test, expect } from "vitest";
import { apply, empty, evaluate, type Decision } from "../src/wallet";
const order: Decision = { id: "one", sku: "compute", approved: true };
const profile = { cards: [1, 0], places: [1] };
const w = apply(empty, profile);
test("requires setup and rejects malformed payment or address choices", () => {
  expect(apply(empty, order)).toBe(empty);
  for (const cards of [[], [0, 0], [7]])
    expect(apply(w, { ...profile, cards })).toBe(w);
  expect(apply(w, { cards: [0], places: [8] })).toBe(w);
});
test("cross-store autofill and immutable receipts", () => {
  const first = apply(w, { ...order, sku: "coffee" });
  const second = apply(apply(first, { cards: [0], places: [0] }), {
    ...order,
    id: "two",
    sku: "notebook",
  });
  expect(second.history.map((d) => [d.method, d.address])).toEqual([
    [1, 1],
    [0, 0],
  ]);
  expect(evaluate(second, "compute", "next").remaining).toBe(6600);
  expect(apply(second, order)).toBe(second);
});
test("over-limit agent purchases can only be declined", () => {
  const over = { ...order, sku: "inference" as const };
  expect(apply(w, over)).toBe(w);
  const skipped = apply(w, { ...over, approved: false });
  expect(skipped.history).toHaveLength(1);
  expect(evaluate(skipped, "compute", "next").remaining).toBe(10000);
});
test("agent budget is scoped to merchant, card and amount", () => {
  const run = { ...order, automatic: true };
  expect(apply(w, run)).toBe(w);
  const authorized = apply(w, { grant: { sku: "compute", left: 2400 } });
  expect(apply(authorized, { ...run, sku: "search" })).toBe(authorized);
  expect(apply(authorized, { ...profile, cards: [0] }).grant).toBe(null);
  expect(apply(authorized, { limit: 1000 }).grant).toBe(null);
  const revoked = apply(authorized, { grant: null });
  expect(apply(revoked, run)).toBe(revoked);
  const first = apply(authorized, run);
  expect(apply(first, run)).toBe(first);
  const second = apply(first, { ...run, id: "two" });
  expect(second.history[0].virtual).not.toBe(second.history[1].virtual);
  expect(second.grant?.left).toBe(0);
  expect(apply(second, { ...run, id: "third" })).toBe(second);
});
test("agent budgets cannot bypass the wallet balance", () => {
  const granted = apply(w, { grant: { sku: "compute", left: 2400 } });
  const spent = Array.from({ length: 5 }).reduce<typeof w>(
    (s, _, i) => apply(s, { ...order, id: String(i), sku: "notebook" }),
    granted,
  );
  expect(apply(spent, { ...order, automatic: true })).toBe(spent);
});
test("a batch commits exactly once and never partially charges", () => {
  const authorized = apply(w, { grant: { sku: "compute", left: 2400 } });
  const tasks = [crypto.randomUUID(), crypto.randomUUID()];
  const batch = { sku: "compute" as const, tasks };
  expect(
    apply(authorized, { ...batch, tasks: [...tasks, crypto.randomUUID()] }),
  ).toBe(authorized);
  expect(apply(authorized, { ...batch, tasks: [tasks[0], tasks[0]] })).toBe(
    authorized,
  );
  const result = apply(authorized, batch);
  expect(result.history).toHaveLength(2);
  expect(result.grant?.left).toBe(0);
  expect(apply(result, batch)).toBe(result);
});
