import { defineApp } from "convex/server";
import { v } from "convex/values";
import auth from "@convex-dev/auth/convex.config.js";
import github from "@convex-dev/auth/components/github/convex.config.js";
const app = defineApp({
  env: {
    AUTH_GITHUB_CLIENT_ID: v.string(),
    AUTH_GITHUB_CLIENT_SECRET: v.string(),
    SITE_URL: v.string(),
    SENTRY_ENVIRONMENT: v.optional(
      v.union(v.literal("development"), v.literal("production")),
    ),
    SENTRY_DSN: v.optional(v.string()),
    HEDRA_WEBHOOK_PUBLIC_KEY: v.optional(v.string()),
    HEDRA_API_KEY: v.optional(v.string()),
    HEDRA_VOICE_ID: v.optional(v.string()),
    HEDRA_REVIEWERS: v.optional(v.string()),
    HEDRA_DAILY_USD: v.optional(v.string()),
  },
});
app.use(auth);
app.use(github, {
  httpPrefix: "/oauth/github",
  env: {
    CLIENT_ID: app.env.AUTH_GITHUB_CLIENT_ID,
    CLIENT_SECRET: app.env.AUTH_GITHUB_CLIENT_SECRET,
  },
});
export default app;
