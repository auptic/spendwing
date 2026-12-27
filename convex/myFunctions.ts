import { getAuthUserId } from "@convex-dev/auth/server";
import { query, mutation, type QueryCtx } from "./_generated/server";
import { limits } from "./schema";
import { simulate, standard } from "./engine";
import { v } from "convex/values";
async function owner(ctx: Pick<QueryCtx, "auth" | "runQuery">) {
  const identity = await getAuthUserId(ctx);
  if (!identity) throw Error("Sign in required");
  return identity;
}
const initial = { count: 5, revision: 0, policy: standard };
export const read = query({
  args: {},
  handler: async (ctx) => {
    const key = await owner(ctx);
    const doc = await ctx.db
      .query("agents")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    return doc
      ? { count: doc.count, revision: doc.revision, policy: doc.policy }
      : initial;
  },
});
export const update = mutation({
  args: { revision: v.number(), reset: v.optional(limits) },
  handler: async (ctx, { revision, reset }) => {
    const key = await owner(ctx);
    const doc = await ctx.db
      .query("agents")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    const current = doc ?? initial;
    if (current.revision !== revision) return false;
    const policy = reset ?? current.policy;
    const count = reset ? 0 : current.count + 1;
    if (simulate(count, policy).rows.length !== count) return false;
    const next = { key, policy, count, revision: revision + 1 };
    if (doc) await ctx.db.replace("agents", doc._id, next);
    else await ctx.db.insert("agents", next);
    return true;
  },
});

import { apply, empty } from "../src/wallet";
import { change } from "./schema";

export const wallet = query({
  args: {},
  handler: async (ctx) => {
    const key = await owner(ctx);
    const doc = await ctx.db
      .query("wallets")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    return doc
      ? { ...doc.data, revision: doc.revision }
      : { ...empty, revision: 0 };
  },
});
export const review = mutation({
  args: {
    revision: v.number(),
    change,
  },
  handler: async (ctx, { revision, change }) => {
    const key = await owner(ctx);
    const doc = await ctx.db
      .query("wallets")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if ((doc?.revision ?? 0) !== revision) return false;
    const current = doc?.data ?? empty;
    if (
      "id" in change &&
      (!/^[a-f0-9-]{36}$/.test(change.id) || current.history.length >= 1000)
    )
      return false;
    const data = apply(current, change);
    if (data === current) return false;
    const next = { key, data, revision: revision + 1 };
    if (doc) await ctx.db.replace("wallets", doc._id, next);
    else await ctx.db.insert("wallets", next);
    return true;
  },
});
