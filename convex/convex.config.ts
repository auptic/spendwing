import { defineApp } from "convex/server";
import { v } from "convex/values";
export default defineApp({
  env: {
    WORKOS_CLIENT_ID: v.optional(v.string()),
    SENTRY_DSN: v.optional(v.string()),
    HEDRA_WEBHOOK_PUBLIC_KEY: v.optional(v.string()),
    HEDRA_API_KEY: v.optional(v.string()),
    HEDRA_VOICE_ID: v.optional(v.string()),
    HEDRA_REVIEWERS: v.optional(v.string()),
    HEDRA_DAILY_USD: v.optional(v.string()),
  },
});
