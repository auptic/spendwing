import * as Sentry from "@sentry/react";
import type { Change } from "./wallet";

const operations = [
  "approve",
  "decline",
  "tasks",
  "grant",
  "defaults",
  "limit",
  "cycle",
  "reset",
  "challenge",
  "estimate",
  "narrate",
  "playback",
] as const;
type Operation = (typeof operations)[number];
export function action(c: Change): Operation {
  return "approved" in c
    ? c.approved
      ? "approve"
      : "decline"
    : "tasks" in c
      ? "tasks"
      : "grant" in c
        ? "grant"
        : "limit" in c
          ? "limit"
          : "defaults";
}
function fields(a: Record<string, unknown> = {}) {
  return Object.fromEntries(
    Object.entries(a).filter((pair): pair is [string, string] => {
      const [k, v] = pair;
      if (typeof v !== "string") return false;
      return k === "operation"
        ? operations.some((x) => x === v)
        : k === "outcome"
          ? ["saved", "blocked", "failed"].includes(v)
          : k === "storage" && ["local", "convex"].includes(v);
    }),
  );
}
export function options(dsn: string): Sentry.BrowserOptions {
  return {
    dsn,
    environment: import.meta.env.MODE,
    release: import.meta.env.VITE_SENTRY_RELEASE,
    maxBreadcrumbs: 0,
    tracePropagationTargets: [],
    tracesSampleRate: import.meta.env.PROD ? 0.1 : 1,
    beforeSendSpan(span) {
      return {
        ...span,
        attributes: {
          ...fields(span.attributes),
          "sentry.op": "spendwing.action",
        },
      };
    },
    beforeSendMetric(metric) {
      return ["spendwing.actions", "spendwing.duration"].includes(metric.name)
        ? { ...metric, attributes: fields(metric.attributes) }
        : null;
    },
    beforeSendLog(log) {
      return log.message === "Spendwing action"
        ? { ...log, attributes: fields(log.attributes) }
        : null;
    },
    beforeSend(event) {
      const tags = fields(event.tags);
      const trace = event.contexts?.trace;
      return {
        type: event.type,
        event_id: event.event_id,
        timestamp: event.timestamp,
        level: event.level,
        release: event.release,
        environment: event.environment,
        platform: "javascript",
        debug_meta: event.debug_meta?.images
          ? {
              images: event.debug_meta.images.flatMap((image) => {
                const asset = image.code_file?.match(
                  /\/assets\/[\w.-]+\.js$/,
                )?.[0];
                return image.type === "sourcemap" &&
                  asset &&
                  /^[a-f0-9-]{36}$/i.test(image.debug_id)
                  ? [
                      {
                        type: "sourcemap" as const,
                        debug_id: image.debug_id,
                        code_file: asset,
                      },
                    ]
                  : [];
              }),
            }
          : undefined,
        tags,
        fingerprint: tags.operation
          ? ["spendwing", tags.operation, tags.storage ?? "unknown"]
          : undefined,
        contexts: trace
          ? { trace: { trace_id: trace.trace_id, span_id: trace.span_id } }
          : undefined,
        exception: {
          values: [
            {
              type: tags.operation ? "ActionFailure" : "ApplicationError",
              value: tags.operation
                ? "Failed " + tags.operation
                : "Unexpected application error",
              stacktrace: {
                frames: (
                  event.exception?.values?.[0]?.stacktrace?.frames ?? []
                ).map(({ filename, lineno, colno }) => ({
                  filename:
                    filename
                      ?.split(/[?#]/)[0]
                      .match(/\/assets\/[\w.-]+\.js$/)?.[0] ?? "app",
                  lineno,
                  colno,
                  in_app: true,
                })),
              },
            },
          ],
        },
      };
    },
  };
}
export async function observe(
  operation: Operation,
  remote: boolean,
  work: () => Promise<boolean>,
) {
  if (!Sentry.getClient()) return work();
  const storage = remote ? "convex" : "local";
  return Sentry.startNewTrace(() =>
    Sentry.startSpan(
      { name: "spendwing." + operation, op: "spendwing.action" },
      async (span) => {
        const start = performance.now();
        let outcome = "failed";
        try {
          const saved = await work();
          outcome = saved ? "saved" : "blocked";
          return saved;
        } catch (error) {
          Sentry.captureException(new Error("Action failure"), {
            tags: { operation, storage },
          });
          throw error;
        } finally {
          const attributes = { operation, storage, outcome };
          span.setAttributes(attributes);
          Sentry.metrics.count("spendwing.actions", 1, { attributes });
          Sentry.metrics.distribution(
            "spendwing.duration",
            performance.now() - start,
            { unit: "millisecond", attributes },
          );
          if (outcome !== "saved")
            Sentry.logger.warn("Spendwing action", attributes);
        }
      },
    ),
  );
}
