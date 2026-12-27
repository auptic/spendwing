import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
export const limits = v.object({ budget: v.number(), limit: v.number() });
const sku = v.union(
  v.literal("compute"),
  v.literal("search"),
  v.literal("inference"),
  v.literal("notebook"),
  v.literal("coffee"),
);
const request = {
  sku,
  id: v.string(),
  approved: v.boolean(),
  automatic: v.optional(v.boolean()),
};
const profile = { cards: v.array(v.number()), places: v.array(v.number()) };
const grant = { sku, left: v.number() };
export const change = v.union(
  v.object(request),
  v.object({ tasks: v.array(v.string()), sku }),
  v.object(profile),
  v.object({ limit: v.number() }),
  v.object({ grant: v.union(v.null(), v.object(grant)) }),
);
export const jobState = v.union(
  ...(
    [
      "queued",
      "submitting",
      "processing",
      "ready",
      "expired",
      "failed",
      "uncertain",
    ] as const
  ).map((x) => v.literal(x)),
);
export default defineSchema({
  users: defineTable({}),
  narrations: defineTable({
    owner: v.string(),
    fingerprint: v.string(),
    count: v.number(),
    policy: limits,
    voice: v.string(),
    state: jobState,
    estimate: v.number(),
    actual: v.optional(v.number()),
    trace: v.optional(v.string()),
    job: v.optional(v.string()),
    notified: v.optional(v.boolean()),
    expires: v.optional(v.number()),
    attempt: v.number(),
  })
    .index("by_owner_run", ["owner", "fingerprint"])
    // Daily reservations need creation-time ordering within each owner.
    // eslint-disable-next-line @convex-dev/no-duplicate-indexes
    .index("by_owner", ["owner"])
    .index("by_state", ["state"])
    .index("by_job", ["job"]),
  wallets: defineTable({
    key: v.string(),
    revision: v.number(),
    data: v.object({
      limit: v.number(),
      cards: v.optional(profile.cards),
      places: v.optional(profile.places),
      grant: v.optional(
        v.union(v.null(), v.object({ ...grant, method: v.number() })),
      ),
      history: v.array(
        v.object({
          ...request,
          method: v.optional(v.number()),
          address: v.optional(v.number()),
          at: v.optional(v.number()),
          virtual: v.optional(v.string()),
        }),
      ),
    }),
  }).index("by_key", ["key"]),
  agents: defineTable({
    key: v.string(),
    policy: limits,
    count: v.number(),
    revision: v.number(),
  }).index("by_key", ["key"]),
});
