import { convexTest } from "convex-test";
import { expect, test, vi } from "vitest";
import schema from "../convex/schema";
import { internal } from "../convex/_generated/api";
import { standard } from "../convex/engine";
test("health monitor counts stale jobs only, including lost submissions", async () => {
  vi.useFakeTimers();
  try {
    const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
    await t.run(async (ctx) => {
      for (const state of [
        "queued",
        "submitting",
        "processing",
        "uncertain",
        "ready",
        "failed",
        "expired",
      ] as const)
        await ctx.db.insert("narrations", {
          owner: "synthetic",
          state,
          fingerprint: state,
          voice: "test",
          policy: standard,
          count: 5,
          estimate: 0,
          attempt: 0,
        });
    });
    expect(await t.query(internal.health.backlog, {})).toBe(0);
    vi.advanceTimersByTime(600001);
    expect(await t.query(internal.health.backlog, {})).toBe(4);
  } finally {
    vi.useRealTimers();
  }
});
