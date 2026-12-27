# Spendwing partner roadmap

The demo should answer two questions. Where does the learned match rule fail? Can we tell when an approval or review breaks without recording wallet contents?

## 1 · Local implementation complete

- Hedra proposes six synthetic cases. The lab checks the run summary and policy, recomputes both threshold decisions and highlights disagreements. Labels are hypothetical. A local JSON import can be fabricated and cannot prove a provider call. Keep a separate provider receipt.
- Hedra can narrate the verified run totals. The operator selects a catalog voice and can estimate first, submit once and resume by job ID. The text comes from the simulator. Model output cannot change a payment or grant.
- Sentry tracks approval, decline, grant changes, task batches, defaults, limits, cycles, resets and challenge imports. Compare saved, blocked and failed outcomes by operation and local or Convex storage. A saved decline is a successful save. A blocked save can mean a revision conflict. Errors group by operation and storage. Browser traces sample 10% in production and 100% in development. Counts and durations are recorded separately.
- Evidence includes 18 passing tests, lint, production build and Chrome checks at 390 and 1366 pixels. Hedra responses were mocked. Sentry used the installed SDK with captured transport. No provider dashboard verification yet.

## 2 · Sentry verified in development, Hedra generation pending

On December 27, 2026, the Spendwing Sentry project received a controlled failure from the local SDK. The resolved issue linked to the challenge trace, one warning log and both spendwing.actions and spendwing.duration. Session Replay remains off. No production deployment was made.

The scoped Hedra key authenticated successfully. The catalog returned 48 voices. Daniel is selected locally. The eight-cycle estimate was USD 0.022 for speech alone. The API wallet was empty with a USD 20 minimum top-up before tax. No paid generation was submitted. Recheck pricing and confirm a spending limit before running challenge or narrate. The operator CLI also reads the ignored .env.operator.local file.

### Verification procedure

**Operator** — Use Node 24. Run eight cycles total in /lab, then Ledger → Export run. Put run.json in the project root. Set HEDRA_API_KEY in the operator shell only. The API wallet pays real provider charges independently of the demo. Agree on a spending ceiling before live generation.

1. Run `npm run --silent review -- challenge run.json > challenge.json` once. Import challenge.json under Integrations. Compare both thresholds and retain the redacted usage record and comparison. A failed call may leave an empty output file.
2. Run `npm run review -- voices` and set HEDRA_VOICE_ID to an available catalog voice. Run `npm run review -- estimate run.json`. If within budget, run `npm run review -- narrate run.json`. Save the printed job ID privately. Resume with `npm run review -- audio JOB_ID` after a polling timeout. Check playback and compare the numbers to the export. Check provider history before resubmitting an uncertain job.
3. Set VITE_SENTRY_DSN for a dedicated sandbox project and VITE_SENTRY_RELEASE to the build identifier. Restart Vite. Run a cycle, import an invalid report, then a valid one. Check the spendwing.cycle trace, spendwing.actions counts, spendwing.duration distribution and Spendwing action warning. In an isolated test profile, simulate storage failure and verify one ActionFailure. Inspect raw events for sensitive fields before expanding access.
4. Save sanitized evidence with date, environment, version, model, cost, elapsed time and actual outcome. Keep signed URLs, provider identifiers, tokens and wallet details out of the public log. Mark each partner live only after readback.

## 3 · Integrated locally, hosted verification pending

**Credit check · December 27, 2026.** The [Build Break FAQ](https://buildbreak.sh/) lists Daytona, Anchor Browser and Photon as universal participant credits. Other partner awards depend on winning in an eligible week. No universal Hedra offer or matching grant email was found. Keep funding at zero unless separately approved.

**Available now.** Open /lab → Integrations. Review the transcript, step through holds, and classify six fixed examples before seeing the scores. The examples use invented scores and exact matching rules independent of the learning loop. On-device reading uses an installed local English voice if available. Checkout receipts omit account, address and card details from spoken text. No Hedra calls are needed for these features.

**Production.** [Spendwing](https://spendwing.joshwilliams-research.workers.dev/) uses Convex Auth with GitHub. The backend checks for a live session and keys data by its user ID. A new GitHub session recovered the saved invoice history. The wallet persisted its sample defaults with zero transactions. The separate GitHub Pages demo remains guest-only.

**Engineering setup.** A free US East Convex development project is linked. Managed WorkOS sign-in, logout, return login and cloud persistence passed with a local frontend. Deployed wallet and invoice queries rejected anonymous reads. See README for startup and isolation checks.

1. Verify isolation with a second real account before broader rollout. Synthetic isolation tests pass. Set HEDRA_REVIEWERS to exact comma-separated Convex user IDs for GitHub deployments only for approved reviewers.
2. Set HEDRA_API_KEY and HEDRA_VOICE_ID only on the backend. Start with HEDRA_DAILY_USD=0. The operator file is local and never uploaded. The cloud workflow can quote with generation disabled. A positive per-reviewer USD allowance enables confirmations. It reserves estimated charges by UTC day and reconciles available final costs. This cannot guarantee a provider billing cap. CLI commands bypass this control.
3. Optionally set HEDRA_WEBHOOK_PUBLIC_KEY to the base64 public key from the [Hedra webhook guide](https://www.hedra.com/docs/pages/developer/v3/webhooks). Verify Ed25519 support in the target runtime before enabling it. Signed callbacks only schedule a provider lookup. Polling also works alone. A lost POST response leaves an uncertain job for manual reconciliation. There is no automatic paid retry. Identical run, policy, model and voice reuse the record even after expiry.
4. Once funded and approved, verify quote, double-click confirmation, job progress, owner-only retrieval, signed link expiry and billed cost. Playback links are bearer URLs. The app stops issuing them after one hour, and the provider controls their actual expiry. Verify a real callback and a polling-only run before claiming hosted success.
5. In Sentry check estimate, narrate and playback operations. These measure browser requests. The Phase 4 chart includes live catalog timing. Paid operations have fixture coverage only.

**Evaluation.** After spending approval only, run `npm run --silent review -- evaluate kimi-k3 > kimi.json` and `npm run --silent review -- evaluate glm-5.3 > glm.json`. Each sends one synthetic batch. Run `npm run review -- compare run.json kimi.json glm.json` offline for false passes, false holds, latency, token totals and malformed responses. Compare costs using provider receipts. The threshold sees a score while models see order fields, so this exercise cannot establish model superiority. Rotate unseen cases before any policy decision. No live comparison, user comprehension study or rendered video has been completed.

**Verification.** 25 automated tests, lint, Convex type checking and production build passed. Local Chrome checks covered 390 and 1366 pixels. Convex tests use synthetic identities and mocked provider responses, including retry, replay, expired output, cross-account isolation and simultaneous confirmations. Add a factual review and comprehension test before turning the interactive walkthrough into a narrated video.

## 4 · Development monitoring and private source-map uploads live

- **Live in Sentry** — The [dashboard](https://spendwing.sentry.io/dashboard/11261140/) shows captured errors, outcomes including blocked saves, p95 latency by operation, failure rate, peak overdue narration count and p95 Hedra latency by operation. Read the percentage formula against the two raw count series. The [monitor](https://spendwing.sentry.io/monitors/11408676/) flags three or more ActionFailure events in ten minutes across environments. The owner confirmed inbox receipt of the single test notification. No artificial alert storm was triggered. Review thresholds after a week of traffic.
- **Deployed in development** — Convex tracks estimate, submit, validation, polling and playback. The operator CLI tracks provider requests including download and available token counts. Verify trace continuity and inspect payloads on the next approved run. Keep prompts, output, identities and signed links private.
- **Scheduled health** — The [development cron](https://spendwing.sentry.io/monitors/11408730/) runs eight synthetic cycles and checks for jobs pending over ten minutes every five minutes. The gauge counts up to 100 records per pending state. One initial check timed out with a missing-monitor warning. Added an ordered flush and verified automatic success at 22:28:54 and 22:33:53 UTC on December 27. Avoid manual checks during normal scheduling. Verify missed-run notification in isolation.
- **Private release** — [Run 52182278024](https://github.com/auptic/spendwing/actions/runs/52182278024) uploaded source maps for commit 6362893 and passed the check for zero remaining maps. The workflow runs manually on main with a separate GitHub environment and a Sentry CI token. [Verification run](https://github.com/auptic/spendwing/actions/runs/52183156580) sent one isolated synthetic exception. Sentry mapped it to src/monitor.ts line 155, column 39. The issue was resolved. Production builds upload their maps privately and retain the sanitized static bundle for one day for Cloudflare deployment. The guest deployment runs independently without Sentry, WorkOS or Convex settings.
- **Privacy** — Keep Replay off wallet and checkout. Assess consent, payload safety and overhead before trialing profiling, masked replay or structured feedback in an isolated synthetic lab.

## Local verification

Run `npm test`, `npm run lint` and `npm run build`. Run the normal checkout smoke test per README. For the partner test, launch a separate server with `VITE_CONVEX_URL='' VITE_SENTRY_DSN=https://public@127.0.0.1:5195/1 npm run dev -- --host 127.0.0.1 --port 5194 --strictPort --bypass-lock`, then run `node scripts/partners-smoke.mjs`. Chrome intercepts the dummy destination.

See [Hedra chat](https://www.hedra.com/docs/pages/developer/v3/chat-completions), [Hedra speech](https://www.hedra.com/docs/pages/developer/v3/generate-audio), [Hedra developer index](https://www.hedra.com/docs/llms.txt) and [Sentry React instrumentation](https://docs.sentry.io/platforms/javascript/guides/react/tracing/instrumentation/).
