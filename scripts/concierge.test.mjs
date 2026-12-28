import { test, expect, vi } from "vitest";
import { answer, SearchAllowance } from "../concierge.mjs";
const plan = {
  category: "headphones",
  store: "both",
  budget: 500,
  color: "any",
  action: "compare",
};
const catalog = async () => ({
  unavailable: [],
  offers: [
    { name: "Blue", category: "headphones", merchant: "JLab", cents: 3500 },
    {
      name: "Black",
      category: "headphones",
      merchant: "Skullcandy",
      cents: 4500,
    },
    { name: "Black", category: "earbuds", merchant: "JLab", cents: 2200 },
  ],
});
test("live ranking applies the written cap even if the model suggests a higher budget", async () => {
  const r = await answer(
    { message: "Headphones under $40" },
    async () => plan,
    catalog,
  );
  expect(r.filters.budget).toBe(40);
  expect(r.offers.map((o) => o.cents)).toEqual([3500]);
  expect(r.text).toContain("$5.00");
});
test("switching categories preserves budget and filters", async () => {
  const r = await answer(
    { message: "Only black earbuds", prior: { ...plan, budget: 30 } },
    async () => ({ ...plan, color: "black" }),
    catalog,
  );
  expect(r.filters.budget).toBe(30);
  expect(r.offers[0].cents).toBe(2200);
});
test("missing or ambiguous budget asks for clarification before searching", async () => {
  const load = vi.fn();
  for (const message of ["Headphones", "Headphones between $20 and $40"]) {
    expect((await answer({ message }, async () => plan, load)).text).toMatch(
      /maximum price/,
    );
  }
  expect(load).not.toHaveBeenCalled();
});
test("fallback remains useful and discloses a model failure", async () => {
  const r = await answer(
    { message: "JLab earbuds $50" },
    async () => {
      throw Error();
    },
    catalog,
  );
  expect(r.ai).toBe(false);
  expect(r.offers[0].cents).toBe(2200);
});
test("blocks card-like text before inference", async () => {
  const parse = vi.fn();
  await answer({ message: "4111 1111 1111 1111" }, parse, catalog);
  expect(parse).not.toHaveBeenCalled();
});
test("daily allowance stops inference at the cap", async () => {
  let state;
  const quota = new SearchAllowance({
    storage: {
      transaction: (fn) =>
        fn({
          get: () => state,
          put: (_, s) => {
            state = s;
          },
        }),
    },
  });
  for (let n = 0; n < 251; n++)
    expect((await (await quota.fetch()).json()).ok).toBe(n < 250);
});
