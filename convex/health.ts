import { internalQuery } from "./_generated/server";
export const backlog = internalQuery({
  args: {},
  handler: async (ctx) => {
    const cutoff = Date.now() - 600000;
    let late = 0;
    for (const state of [
      "queued",
      "submitting",
      "processing",
      "uncertain",
    ] as const) {
      const oldest = await ctx.db
        .query("narrations")
        .withIndex("by_state", (q) =>
          q.eq("state", state).lt("_creationTime", cutoff),
        )
        .take(100);
      late += oldest.length;
    }
    return late;
  },
});
