import { env } from "./_generated/server";

import { v } from "convex/values";
import {
  action,
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
  type ActionCtx,
} from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { simulate, type Policy } from "./engine";
import { limits } from "./schema";
import { transcript } from "../src/stress";

const args = {
  trace: v.optional(v.string()),
  count: v.number(),
  policy: limits,
};
const id = v.id("narrations");
const model = "/models/elevenlabs-v3";
const jobs = internal.narrations;
type Input = { count: number; policy: Policy };
type Job = Doc<"narrations">;
async function owner(ctx: Pick<QueryCtx, "auth">) {
  const user = await ctx.auth.getUserIdentity();
  if (!user || !env.HEDRA_REVIEWERS?.split(",").includes(user.tokenIdentifier))
    throw Error("Reviewer access required");
  return user.tokenIdentifier;
}
function voice() {
  const value = env.HEDRA_VOICE_ID;
  if (!value) throw Error("Voice unavailable");
  return value;
}
function fingerprint({ count, policy }: Input) {
  return JSON.stringify([
    model,
    voice(),
    count,
    policy.budget,
    policy.limit,
    1,
  ]);
}
function payload({ count, policy }: Input, voice_id: string) {
  const run = simulate(count, policy);
  if (!count || run.rows.length !== count) throw Error("Invalid run");
  return { input: { voice_id, text: transcript(run) } };
}
function cost(data: { currency?: string; cost?: number }) {
  return data.currency === "USD" &&
    typeof data.cost === "number" &&
    Number.isFinite(data.cost) &&
    data.cost >= 0
    ? data.cost
    : undefined;
}
type Stage = "estimate" | "submit" | "poll" | "validation" | "playback";
async function report(
  ctx: ActionCtx,
  operation: Stage,
  start: number,
  status: number,
  trace?: string,
) {
  if (!env.SENTRY_DSN) return;
  try {
    await ctx.scheduler.runAfter(0, internal.telemetry.record, {
      operation,
      start,
      end: Date.now(),
      status,
      trace: trace?.match(/^[a-f0-9]{32}-[a-f0-9]{16}-[01]$/)?.[0],
    });
  } catch {
    /* Telemetry must never retry a provider request. */
  }
}
async function request(
  ctx: ActionCtx,
  operation: Stage,
  trace: string | undefined,
  path: string,
  body?: object,
) {
  const start = Date.now();
  let status = 0;
  try {
    const key = env.HEDRA_API_KEY;
    if (!key) throw Error("Missing provider");
    const response = await fetch("https://api.hedra.com/v3" + path, {
      method: body ? "POST" : "GET",
      headers: {
        Authorization: "Key " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      redirect: "error",
    });
    status = response.status;
    if (!response.ok) throw Error("Provider unavailable");
    return await response.json();
  } finally {
    await report(ctx, operation, start, status, trace);
  }
}
function allowance() {
  const n = Number(env.HEDRA_DAILY_USD);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
export const current = query({
  args,
  handler: async (ctx, input) => {
    const user = await ctx.auth.getUserIdentity();
    if (
      !user ||
      !env.HEDRA_REVIEWERS?.split(",").includes(user.tokenIdentifier) ||
      !env.HEDRA_VOICE_ID
    )
      return null;
    const row = await ctx.db
      .query("narrations")
      .withIndex("by_owner_run", (q) =>
        q
          .eq("owner", user.tokenIdentifier)
          .eq("fingerprint", fingerprint(input)),
      )
      .unique();
    return {
      enabled: allowance() > 0,
      job: row
        ? {
            id: row._id,
            state: row.state,
            estimate: row.estimate,
            actual: row.actual,
            expires: row.expires,
          }
        : null,
    };
  },
});
export const quote = action({
  args,
  handler: async (ctx, input) => {
    await owner(ctx);
    const amount = cost(
      await request(
        ctx,
        "estimate",
        input.trace,
        model + "/estimate",
        payload(input, voice()),
      ),
    );
    if (amount === undefined) throw Error("No USD estimate");
    return { amount, fingerprint: fingerprint(input) };
  },
});
export const confirm = action({
  args: { ...args, amount: v.number(), fingerprint: v.string() },
  handler: async (ctx, input): Promise<Id<"narrations">> => {
    const user = await owner(ctx);
    if (!allowance() || input.fingerprint !== fingerprint(input))
      throw Error("Disabled or stale quote");
    const price = cost(
      await request(
        ctx,
        "estimate",
        input.trace,
        model + "/estimate",
        payload(input, voice()),
      ),
    );
    if (price !== input.amount || price <= 0) throw Error("Refresh estimate");
    return ctx.runMutation(jobs.reserve, { ...input, owner: user });
  },
});
export const reserve = internalMutation({
  args: {
    ...args,
    owner: v.string(),
    amount: v.number(),
    fingerprint: v.string(),
  },
  handler: async (ctx, input) => {
    const existing = await ctx.db
      .query("narrations")
      .withIndex("by_owner_run", (q) =>
        q.eq("owner", input.owner).eq("fingerprint", input.fingerprint),
      )
      .unique();
    if (existing) return existing._id;
    const start = Math.floor(Date.now() / 86400000) * 86400000;
    const today = await ctx.db
      .query("narrations")
      .withIndex("by_owner", (q) =>
        q.eq("owner", input.owner).gte("_creationTime", start),
      )
      .collect();
    const used = today.reduce((sum, r) => sum + (r.actual ?? r.estimate), 0);
    if (
      used + input.amount > allowance() ||
      fingerprint(input) !== input.fingerprint
    )
      throw Error("Limit reached");
    const { amount, ...data } = input;
    if (data.trace && !/^[a-f0-9]{32}-[a-f0-9]{16}-[01]$/.test(data.trace))
      throw Error("Invalid trace");
    const key = await ctx.db.insert("narrations", {
      ...data,
      voice: voice(),
      estimate: amount,
      state: "queued",
      attempt: 0,
    });
    await ctx.scheduler.runAfter(0, jobs.submit, { id: key });
    await ctx.scheduler.runAfter(120000, jobs.timeout, { id: key });
    return key;
  },
});
export const claim = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get("narrations", id);
    if (row?.state !== "queued") return null;
    await ctx.db.patch("narrations", id, { state: "submitting" });
    return row;
  },
});
export const timeout = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get("narrations", id);
    if (row?.state === "submitting" || row?.state === "queued")
      await ctx.db.patch("narrations", id, { state: "uncertain" });
  },
});
export const submit = internalAction({
  args: { id },
  handler: async (ctx, { id }): Promise<void> => {
    const row: Job | null = await ctx.runMutation(jobs.claim, { id });
    if (!row) return;
    let job: string | undefined;
    try {
      if (!allowance() || !env.HEDRA_REVIEWERS?.split(",").includes(row.owner))
        throw Error();
      const webhook =
        env.HEDRA_WEBHOOK_PUBLIC_KEY && env.CONVEX_SITE_URL
          ? env.CONVEX_SITE_URL + "/hedra/webhook"
          : undefined;
      const result = await request(ctx, "submit", row.trace, model, {
        ...payload(row, row.voice),
        webhook,
      });
      if (
        typeof result.job_id === "string" &&
        /^[\w-]{1,160}$/.test(result.job_id)
      )
        job = result.job_id;
    } catch {
      /* A lost response must never trigger a second paid submission. */
    }
    await ctx.runMutation(jobs.accept, { id, job });
  },
});
export const accept = internalMutation({
  args: { id, job: v.optional(v.string()) },
  handler: async (ctx, { id, job }) => {
    if ((await ctx.db.get("narrations", id))?.state !== "submitting") return;
    await ctx.db.patch(
      "narrations",
      id,
      job ? { state: "processing", job } : { state: "uncertain" },
    );
    if (job) await ctx.scheduler.runAfter(3000, jobs.poll, { id });
  },
});
export const lookup = internalQuery({
  args: { id },
  handler: (ctx, { id }) => ctx.db.get("narrations", id),
});
export const poll = internalAction({
  args: { id },
  handler: async (ctx, { id }): Promise<void> => {
    const row: Job | null = await ctx.runQuery(jobs.lookup, { id });
    if (row?.state !== "processing" || !row.job) return;
    let result;
    try {
      result = await request(ctx, "poll", row.trace, "/jobs/" + row.job);
    } catch {
      /* retry reads only */
    }
    const checked = Date.now();
    const output = result?.outputs?.[0];
    const state =
      result?.status === "FAILED"
        ? "failed"
        : result?.status === "COMPLETED"
          ? output?.status === "COMPLETED" && output.url
            ? "ready"
            : output?.status === "EXPIRED"
              ? "expired"
              : "failed"
          : "processing";
    if (result?.status === "COMPLETED")
      await report(
        ctx,
        "validation",
        checked,
        state === "ready" ? 200 : 422,
        row.trace,
      );
    await ctx.runMutation(jobs.advance, {
      id,
      state,
      attempt: row.attempt,
      actual: result ? cost(result) : undefined,
    });
  },
});
export const advance = internalMutation({
  args: {
    id,
    attempt: v.number(),
    actual: v.optional(v.number()),
    state: v.union(
      v.literal("ready"),
      v.literal("failed"),
      v.literal("expired"),
      v.literal("processing"),
    ),
  },
  handler: async (ctx, { id, state, attempt, actual }) => {
    const row = await ctx.db.get("narrations", id);
    if (row?.state !== "processing" || row.attempt !== attempt) return;
    if (state === "processing" && attempt >= 30) {
      await ctx.db.patch("narrations", id, { state: "uncertain" });
      return;
    }
    await ctx.db.patch("narrations", id, {
      state,
      attempt: attempt + 1,
      actual,
      expires: state === "ready" ? Date.now() + 3600000 : undefined,
    });
    if (state === "processing")
      await ctx.scheduler.runAfter(
        Math.min(30000, 3000 * 2 ** attempt),
        jobs.poll,
        { id },
      );
    if (state === "ready")
      await ctx.scheduler.runAfter(3600000, jobs.expire, { id });
  },
});
export const expire = internalMutation({
  args: { id },
  handler: async (ctx, { id }) => {
    if ((await ctx.db.get("narrations", id))?.state === "ready")
      await ctx.db.patch("narrations", id, { state: "expired" });
  },
});
export const playback = action({
  args: { id, trace: v.optional(v.string()) },
  handler: async (ctx, { id, trace }): Promise<string> => {
    const user = await owner(ctx);
    const row: Job | null = await ctx.runQuery(jobs.lookup, { id });
    if (
      row?.owner !== user ||
      row.state !== "ready" ||
      !row.job ||
      !row.expires ||
      row.expires <= Date.now()
    )
      throw Error("Unavailable");
    const output = (await request(ctx, "playback", trace, "/jobs/" + row.job))
      .outputs?.[0];
    if (
      output?.status !== "COMPLETED" ||
      typeof output.url !== "string" ||
      new URL(output.url).protocol !== "https:"
    )
      throw Error("Unavailable");
    return output.url;
  },
});
export const notify = internalMutation({
  args: { job: v.string() },
  handler: async (ctx, { job }) => {
    const row = await ctx.db
      .query("narrations")
      .withIndex("by_job", (q) => q.eq("job", job))
      .unique();
    if (
      !row ||
      row.notified ||
      !["processing", "uncertain"].includes(row.state)
    )
      return;
    await ctx.db.patch("narrations", row._id, {
      notified: true,
      state: "processing",
    });
    await ctx.scheduler.runAfter(0, jobs.poll, { id: row._id });
  },
});
