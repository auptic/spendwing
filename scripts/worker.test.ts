import { test, expect, vi, afterEach } from "vitest";
import { convexTest } from "convex-test";
import { internal } from "../convex/_generated/api";
import schema from "../convex/schema";
const sdk = vi.hoisted(() => ({
  getClient: () => true,
  captureCheckIn: vi.fn(() => "test-check"),
  flush: vi.fn(async () => true),
  metrics: { gauge: vi.fn(), distribution: vi.fn() },
  continueTrace: vi.fn((_args, callback: () => void) => callback()),
  startInactiveSpan: vi.fn(() => ({ end: vi.fn(), setStatus: vi.fn() })),
}));
vi.mock("@sentry/node", () => sdk);
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
test("scheduled synthetic check emits success and detects recovery without calling Hedra", async () => {
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  vi.stubEnv("SENTRY_DSN", "https://public@example.invalid/1");
  vi.useFakeTimers();
  const key = await t.run(async (ctx) =>
    ctx.db.insert("narrations", {
      owner: "synthetic",
      state: "processing",
      fingerprint: "probe",
      voice: "test",
      policy: { budget: 25000, limit: 2500 },
      count: 8,
      estimate: 0,
      attempt: 0,
    }),
  );
  vi.advanceTimersByTime(700000);
  expect(await t.action(internal.telemetry.heartbeat, {})).toBe(1);
  expect(sdk.flush.mock.invocationCallOrder[0]).toBeGreaterThan(
    sdk.captureCheckIn.mock.invocationCallOrder[0],
  );
  expect(sdk.flush.mock.invocationCallOrder[0]).toBeLessThan(
    sdk.captureCheckIn.mock.invocationCallOrder[1],
  );
  expect(sdk.captureCheckIn).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: "error" }),
  );
  await t.run(async (ctx) =>
    ctx.db.patch("narrations", key, { state: "ready" }),
  );
  expect(await t.action(internal.telemetry.heartbeat, {})).toBe(0);
  expect(sdk.captureCheckIn).toHaveBeenLastCalledWith(
    expect.objectContaining({ status: "ok" }),
  );
});
test("worker reports only fixed provider attributes and valid trace IDs", async () => {
  const t = convexTest(schema, import.meta.glob("../convex/**/*.ts"));
  vi.stubEnv("SENTRY_DSN", "https://public@example.invalid/1");
  const probe = {
    operation: "poll" as const,
    start: 1000,
    end: 1120,
    status: 429,
  };
  await t.action(internal.telemetry.record, {
    ...probe,
    trace: "private-marker",
  });
  expect(sdk.continueTrace).not.toHaveBeenCalled();
  await t.action(internal.telemetry.record, {
    ...probe,
    trace: "a".repeat(32) + "-" + "b".repeat(16) + "-1",
  });
  expect(sdk.continueTrace).toHaveBeenCalledOnce();
  expect(sdk.metrics.distribution).toHaveBeenCalledWith(
    "spendwing.provider.duration",
    120,
    {
      unit: "millisecond",
      attributes: { operation: "poll", model: "elevenlabs-v3", status: 429 },
    },
  );
});
