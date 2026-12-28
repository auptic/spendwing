import { expect, test } from "vitest";
import { amount, compare, matches, type Offer } from "../src/offers";
test("the deadline changes the best affordable offer", () => {
  expect(compare(10000, true)[0]).toMatchObject({ cents: 8900, reason: "" });
  expect(compare(10000, false)[0]).toMatchObject({ cents: 6900, reason: "" });
  expect(compare(8899, true).every((x) => x.reason)).toBe(true);
});
test("rejects invalid budgets and handles exact cents", () => {
  for (const v of ["", "-1", "NaN", "1.234", "2e2"]) expect(amount(v)).toBe(0);
  expect(amount("39.99")).toBe(3999);
});
test("filters by category and cap, sorted by lowest item price", () => {
  const offers = [
    { category: "headphones", cents: 4000 },
    { category: "headphones", cents: 3999 },
    { category: "earbuds", cents: 3000 },
    { category: "headphones", cents: 3900 },
  ] as Offer[];
  expect(
    matches({ offers, unavailable: [] }, "headphones", 3999).map(
      (o) => o.cents,
    ),
  ).toEqual([3900, 3999]);
});
