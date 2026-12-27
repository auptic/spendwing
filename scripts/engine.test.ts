import { test, expect, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "../convex/schema";
import { api } from "../convex/_generated/api";
import { simulate } from "../convex/engine";
test("policy is bounded and accounting balances", () => {
  for (const limit of [1, 12, 500, 2500, 5000]) {
    const run = simulate(100, { budget: 5000, limit });
    let spent = 0,
      score = 0;
    for (const row of run.rows) {
      expect(row.score).toBeGreaterThanOrEqual(score);
      score = row.score;
      expect(row.fee).toBeLessThanOrEqual(limit);
      if (row.paid) expect(row.amount).toBeLessThanOrEqual(limit);
      spent += row.fee + (row.paid ? row.amount : 0);
      expect(row.spent).toEqual(spent);
    }
    expect(spent).toBeLessThanOrEqual(5000);
  }
});
test("threshold learns, cap and duplicates hold", () => {
  const run = simulate(7);
  expect(run.score).toBeGreaterThan(simulate(0).score);
  expect(run.rows[6].reason).toBe("Duplicate invoice");
  expect(run.rows[2].paid).toBe(false);
  expect(() => simulate(1, { budget: -1, limit: 2 })).toThrow();
});
test("Convex rejects stale decisions and isolates sessions", async () => {
  const backend = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  const t = backend.withIdentity({ subject: "first" });
  const args = { revision: 0 };
  await expect(backend.mutation(api.myFunctions.update, args)).rejects.toThrow(
    /Sign in/,
  );
  expect(await t.mutation(api.myFunctions.update, args)).toBe(true);
  expect(await t.mutation(api.myFunctions.update, args)).toBe(false);
  expect((await t.query(api.myFunctions.read, {})).count).toBe(6);
  expect(
    (
      await backend
        .withIdentity({ subject: "second" })
        .query(api.myFunctions.read, {})
    ).count,
  ).toBe(5);
});
test("feedback adjusts the next search step", () => {
  const rows = simulate(9).rows;
  expect(rows[1].radius).toBeGreaterThan(rows[0].radius);
  expect(rows[8].radius).toBeLessThan(rows[7].radius);
  expect(rows[8].score).toBe(rows[7].score);
});
test("Convex wallet independently rejects over-limit, stale, and duplicate approvals", async () => {
  const backend = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  const t = backend.withIdentity({ subject: "first" });
  expect(
    await t.mutation(api.myFunctions.review, {
      revision: 0,
      change: { cards: [0], places: [0] },
    }),
  ).toBe(true);
  const args = {
    revision: 1,
    change: {
      id: crypto.randomUUID(),
      sku: "compute" as const,
      approved: true,
    },
  };
  const review = api.myFunctions.review;
  await expect(backend.query(api.myFunctions.wallet, {})).rejects.toThrow();
  await expect(backend.mutation(review, args)).rejects.toThrow();
  expect(
    (
      await backend
        .withIdentity({ subject: "second" })
        .query(api.myFunctions.wallet, {})
    ).revision,
  ).toBe(0);
  await expect(
    t.query(api.myFunctions.wallet, { key: "other" } as never),
  ).rejects.toThrow();
  expect(
    await t.mutation(review, {
      ...args,
      change: { ...args.change, sku: "inference" },
    }),
  ).toBe(false);
  expect(await t.mutation(review, args)).toBe(true);
  expect(await t.mutation(review, { ...args, change: { limit: 5000 } })).toBe(
    false,
  );
  expect(await t.mutation(review, { ...args, revision: 2 })).toBe(false);
  expect((await t.query(api.myFunctions.wallet, {})).history).toHaveLength(1);
});

// Only unit fixtures use synthetic principals. See sessions.test.ts for component checks.
vi.mock("@convex-dev/auth/server", () => ({
  getAuthUserId: async (ctx: {
    auth: {
      getUserIdentity: () => Promise<{ tokenIdentifier: string } | null>;
    };
  }) => (await ctx.auth.getUserIdentity())?.tokenIdentifier ?? null,
}));
