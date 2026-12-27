import { getAuthUserId } from "@convex-dev/auth/server";
import { v } from "convex/values";
import { vGithubProfile } from "@convex-dev/auth/methods/github/server";
import { internalMutation, internalQuery } from "./_generated/server";
export const createUser = internalMutation({
  args: {
    method: v.object({ name: v.literal("github"), profile: vGithubProfile }),
  },
  returns: v.id("users"),
  handler: (ctx) => ctx.db.insert("users", {}),
});

export const viewer = internalQuery({
  args: {},
  returns: v.union(v.null(), v.id("users")),
  handler: async (ctx) => await getAuthUserId(ctx),
});
