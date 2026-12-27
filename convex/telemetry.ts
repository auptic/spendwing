"use node";
import * as Sentry from "@sentry/node";
import { v } from "convex/values";
import { env, internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { simulate } from "./engine";

function enabled() {
  if (!env.SENTRY_DSN) return false;
  if (!Sentry.getClient())
    Sentry.init({
      dsn: env.SENTRY_DSN,
      environment: env.SENTRY_ENVIRONMENT ?? "development",
      defaultIntegrations: false,
      maxBreadcrumbs: 0,
      tracesSampleRate: 1,
      tracePropagationTargets: [],
      beforeSend: () => null,
      beforeSendLog: () => null,
    });
  return true;
}
export const record = internalAction({
  args: {
    operation: v.union(
      v.literal("estimate"),
      v.literal("submit"),
      v.literal("poll"),
      v.literal("validation"),
      v.literal("playback"),
    ),
    start: v.number(),
    end: v.number(),
    status: v.number(),
    trace: v.optional(v.string()),
  },
  handler: async (_ctx, { operation, start, end, status, trace }) => {
    if (!enabled()) return;
    const attributes = { operation, model: "elevenlabs-v3", status };
    const emit = () => {
      const span = Sentry.startInactiveSpan({
        name: "hedra." + operation,
        op: "provider.request",
        startTime: new Date(start),
        attributes,
      });
      span.setStatus({ code: status >= 200 && status < 300 ? 1 : 2 });
      span.end(new Date(end));
      Sentry.metrics.distribution("spendwing.provider.duration", end - start, {
        unit: "millisecond",
        attributes,
      });
    };
    if (trace && /^[a-f0-9]{32}-[a-f0-9]{16}-[01]$/.test(trace))
      Sentry.continueTrace({ sentryTrace: trace, baggage: undefined }, emit);
    else emit();
    await Sentry.flush(3000);
  },
});
export const heartbeat = internalAction({
  args: {},
  handler: async (ctx): Promise<number | null> => {
    if (!enabled()) return null;
    const monitorSlug =
      "spendwing-" + (env.SENTRY_ENVIRONMENT ?? "development");
    const start = Date.now();
    const checkInId = Sentry.captureCheckIn(
      { monitorSlug, status: "in_progress" },
      {
        schedule: { type: "interval", value: 5, unit: "minute" },
        checkinMargin: 2,
        maxRuntime: 2,
        failureIssueThreshold: 1,
        recoveryThreshold: 1,
      },
    );
    // Deliver the start before a fast synthetic run can finish out of order.
    await Sentry.flush(3000);
    let ok = false;
    try {
      const late: number = await ctx.runQuery(internal.health.backlog, {});
      Sentry.metrics.gauge("spendwing.overdue", late, { unit: "none" });
      const run = simulate(8);
      ok =
        run.rows.length === 8 &&
        run.rows[6].reason === "Duplicate invoice" &&
        run.score === 99 &&
        late === 0;
      return late;
    } finally {
      Sentry.captureCheckIn({
        monitorSlug,
        checkInId,
        status: ok ? "ok" : "error",
        duration: (Date.now() - start) / 1000,
      });
      await Sentry.flush(5000);
    }
  },
});
