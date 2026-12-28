# Hackathon log

- **Project:** Spendwing
- **Event:** Build Break
- **What it does:** Spendwing helps shoppers compare products under a budget, practice approving an agent purchase and review invoice decisions in a Convex-backed lab.
- **Live app:** https://spendwing.joshwilliams-research.workers.dev/
- **Repo:** https://github.com/auptic/spendwing
- **Frontend:** Other
- **Convex deployment:** https://trustworthy-ant-619.convex.cloud
- **Components:** @convex-dev/auth
- **Partner stack:** convex, workos, daytona, treg, composio, mastra, sentry, hedra
- **Convex features:** schema, indexes, realtime queries, mutations, actions, scheduled jobs, HTTP actions
- **Auth:** Convex Auth
- **AI models:** @cf/meta/llama-3.3-70b-instruct-fp8-fast (Workers AI), kimi-k3, glm-5.3 and elevenlabs-v3 (optional through Hedra)
- **Started:** 2026-12-27T19:53:35Z
- **Last updated:** 2026-12-28T07:15:55Z

## Partner evidence

- **Convex:** reviewer-owned narration records and scheduled actions (`convex/narrations.ts`), optional wallet and invoice state with revision checks (`src/Checkout.tsx`, `convex/schema.ts`, `convex/myFunctions.ts`, `src/App.tsx`)
- **WorkOS:** earlier development sign-in only (`src/main.tsx`). Production uses Convex Auth (`convex/auth.ts`, `convex/users.ts`, `convex/convex.config.ts`).
- **Daytona:** optional Python replay of 2,121 scenarios (`scripts/review.mjs`, `scripts/drift.mjs`)
- **Treg:** optional read-only tool search (`scripts/review.mjs`)
- **Composio:** optional payment tool discovery (`scripts/review.mjs`)
- **Mastra:** scores 21 shifts, invoice runs and synthetic exception labels locally (`scripts/drift.mjs`, `scripts/review.mjs`, `research/model-check.mjs`)
- **Sentry:** verified development cron checks, private source map upload, provider latency, error reporting, action traces, warnings, counts and duration metrics (`convex/telemetry.ts`, `.github/workflows/sentry-release.yml`, `scripts/provider-observer.mjs`, `src/monitor.ts`, `src/Checkout.tsx`, `src/App.tsx`)
- **Hedra:** verified catalog and cost estimate, optional synthetic challenges, threshold comparisons, speech estimates and resumable narration (`scripts/hedra.mjs`, `src/Challenge.tsx`)

## Log

### 2026-12-27 - working tree
Renamed the prototype Spendwing and separated the invoice learning lab from checkout. Verified an eight-cycle invoice export with Mastra (`convex/engine.ts`, `scripts/review.mjs`).
Added simulated verification, saved payment and shipping choices, repeat checkout, agent budgets and receipts (`src/Checkout.tsx`, `src/wallet.ts`).
Verified mobile and desktop checkout. Replaying one approved link produced a single debit, while separately approved links produced separate debits (`scripts/checkout-smoke.mjs`, `research/replay.test.mjs`).
Added an offline scorer for 16 synthetic payment exceptions and tested a manual baseline (`research/model-check.mjs`). All 12 automated tests passed.
External services and native agent invocation remain unverified. Times use source files because there are no commits.

### 2026-12-27 - working tree
Added a six-case Hedra challenge to the lab and operator commands for narrated summaries. Tested provider responses with fixtures.
Instrumented checkout and lab actions with Sentry. Verified captured telemetry and report imports at mobile and desktop widths.
All 18 tests and both checkout smoke widths passed. Live provider results remain unverified (`PARTNER_ROADMAP.md`).

### 2026-12-27 - development verification
Verified the Spendwing React SDK against Sentry with a synthetic challenge failure. The linked trace showed one log and both the action counter and duration distribution. Resolved the test issue.
Verified Hedra voice discovery and an eight-cycle narration estimate through the operator CLI. No generation was submitted. The API wallet needs funding.

### 2026-12-27 - Phase 3 working tree
Added on-device receipt reading, a walkthrough of held invoices and six independent review cases. Added an optional model comparison command (`src/ReviewLab.tsx`, `scripts/evaluation.mjs`).
Tested authenticated Convex narration with synthetic identities, provider fixtures, signed webhook verification, spending checks and deduplicated submission (`scripts/narrations.test.ts`).
All 25 tests passed. Verified the lab and checkout at mobile and desktop widths. Hosted narration, real callbacks and paid model runs remain unverified.

### 2026-12-27 - Phase 4 development monitoring
Added verified identity checks for cloud wallets and invoice runs (`convex/myFunctions.ts`). Added server spans and a scheduled check for stalled jobs and simulator regressions (`convex/telemetry.ts`, `convex/health.ts`, `convex/crons.ts`).
Saved the Sentry dashboard and action failure monitor. Added a private source map workflow. Hosted sign-in, scheduled check-ins, notification delivery and source mapping still need live verification.
All 29 tests, lint, Convex type checks and the production build passed. Checkout and partner smoke tests passed at 390 and 1366 pixels with external traffic intercepted.

### 2026-12-27 - Authenticated development and scheduled monitoring
Deployed the Convex development backend with managed WorkOS sign-in. Saved a synthetic cycle, reloaded, signed out and signed back in. Guest and cloud history stayed separate. Anonymous wallet and agent reads were rejected.
Added peak overdue jobs to the Sentry dashboard. After a startup timeout, ordered the check-in reports and verified a successful automatic run (`convex/telemetry.ts`). All 29 tests passed.
Prepared a separate guest build for GitHub Pages. Authentication and server monitoring remain development features. No paid generation or hackathon submission.

### 2026-12-27 - Public guest demo and private release checks
Published the [guest demo](https://auptic.github.io/spendwing/) and verified checkout opens. Saved a cycle in the [invoice lab](https://auptic.github.io/spendwing/lab/) and confirmed it survived reload. The public build uses browser storage. Cloud authentication and monitoring run separately in development.
Verified two consecutive automatic Sentry checks, one personal test dispatch and a sixth dashboard chart with read-only Hedra catalog latency. The [release workflow](https://github.com/auptic/spendwing/actions/runs/52182278024) uploaded source maps and confirmed the build retained none. A mapped error from that build remains unverified.

### 2026-12-27 - Invoice score drift
Added a local comparison of 101 thresholds across 21 score shifts (`src/DriftLab.tsx`). Mastra checked the learned rule at all 21 shifts. Local Python matched both error counts in all 2,121 scenarios. Hosted Daytona replay remains unverified.
All 32 tests, lint, guest build and Chrome checks at 390 and 1366 pixels passed. The new preview has not been deployed.

### 2026-12-27 - Production sign-in and Sentry verification
Deployed the Cloudflare app and production Convex Auth with GitHub. Saved an invoice cycle, confirmed guest separation on logout and restored the cycle in a new session. Sample wallet defaults persisted with zero transactions. The anonymous read was denied.
Verified one [private release test](https://github.com/auptic/spendwing/actions/runs/52183156580) mapped to the original TypeScript and resolved the issue. Test notification receipt was confirmed. The release suite passed 30 tests.

### 2026-12-27 - Captioned demo and judge walkthrough
Added a captioned film to the [guest demo](https://auptic.github.io/spendwing/) (`src/Home.tsx`, `public/spendwing.vtt`) and a [two-minute invoice walkthrough](STACK_SHOWCASE.md).
All 33 tests, lint and the guest build passed on Node 24. The local Python replay verified 2,121 scenarios.

### 2026-12-28 - 6efabda
Added [Ask Spendwing](https://spendwing.joshwilliams-research.workers.dev/#ask) on Cloudflare Workers. Shoppers can refine a Shopify search, compare offers and prepare an unpaid checkout after a price and variant recheck (`src/Ask.tsx`, `concierge.mjs`, `shop-catalog.mjs`).
Added [practice orders](https://spendwing.joshwilliams-research.workers.dev/#order) that check the full total against a spending limit. Live Shop Pay and Link purchases require separate provider approval and configuration (`practice.mjs`, `shop-pay.mjs`, `hosted-order.mjs`).
Published a [captioned judge walkthrough](https://spendwing.joshwilliams-research.workers.dev/under-the-hood/) covering budgets, conflicting approvals and the invoice lab (`public/under-the-hood/index.html`).
All 92 automated tests passed on Node 24. Lint, type checking and the production frontend build passed.
