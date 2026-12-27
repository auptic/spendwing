# Spendwing | Product, model and Build Break plan

27 December 2026 · [Research brief](brief.md) · [Pilot calculator](pilot.html) · [Build log](../hackathon.md)

**Demo goal.** Ask an agent to buy a dataset once. Lose the response, retry from a second agent, and prove only one charge exists. Show a paid but incomplete result, a resolved replacement and the final cost to deliver an accepted report. This is a proposed demo. The current wallet simulates approvals and does not yet fulfill orders.

## Build in this order

| Priority and owner | What to change | Acceptance evidence |
|---|---|---|
| 1 · Wallet engineer | Give every job an owner, project, stable task ID and purpose. Keep a separate purchase ID for each intended line item and an attempt ID for each try. Pass the same purchase ID through the skill and backend on retry. Snapshot the approved vendor, SKU, units, all-in price, currency, recurring terms and expiry. | Two clients retry one job concurrently. One approved charge and one receipt appear. Two intentional orders can still proceed. Repricing the catalog leaves prior balances unchanged. |
| 2 · Backend engineer | Use Convex to persist requests, permissions, attempts, holds and receipts. Isolate users and organizations. Give the agent read-only status for its own request. Require reapproval on material changes. | The demo rejects cross-account access, expired grants and changed subscriptions. An interrupted sign-in resumes the same order. A second tab sees the decision immediately. |
| 3 · Payments engineer | Serialize budget reservations. Keep order, settlement and delivery statuses separate. On a timeout, query the provider before another attempt. Deduplicate confirmation events. Start with a fake provider and scripted events. | Replay out-of-order confirmations, two concurrent orders, a late refund and a paid order missing delivery. The balance and refund history reconcile. Unknown status stays on hold. |
| 4 · Product and finance | Add a review inbox with three actions: check status, recover missing delivery, or request approval. Attach an acceptance rule and a redacted evidence reference to every task. Export one row per cost event grouped by customer, job and outcome. | A reviewer can trace each dollar to the approval and output, with unresolved items visible. The dashboard reconciles to the export. Show cost per accepted result and review minutes. |
| 5 · Evaluation lead | Run a model in read-only shadow mode against reviewer decisions. Change recommendations only after an independent evaluation. | On frozen cases measure incorrect matches, missed duplicates, delay and cost. Log versions and outcomes. Maintain a one-click rollback. |

The current wallet derives historical spend from the current product catalog. Snapshot amounts before adding dynamic prices. The existing email code and browser key are for simulation. Do not use them to protect production funds. Keep the previous learning lab separate while this foundation is built.

## More AI models, each with a measurable job

The current code references `kimi-k3` in an optional Hedra CLI review of the invoice lab. The checkout and its purchase limits run without an LLM. A downloadable skill is not evidence of an OpenAI or Claude model invocation.

| Candidate | Proposed test | Evidence for adoption |
|---|---|---|
| Rules only | Compare IDs, amount, currency, budget, merchant, grant status and duplicate event IDs. | Baseline for cost and correctness. Never defer deterministic controls to a model. |
| [Hedra GLM 5.3 Flash](https://www.hedra.com/docs/pages/developer/v3/chat-completions) · `glm-5.3-flash` | Classify short exception descriptions into the nine review categories. | Cost per correctly routed exception, p95 response time, false matches. |
| [OpenAI GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna) and [Claude Haiku 5.5](https://platform.claude.com/docs/en/about-claude/models/overview) | Run the identical blinded task independently as challengers. Select one primary if evidence supports it. | Compare them on the same labeled cases and timeouts. No production triple billing. |
| [Hedra Kimi K3](https://www.hedra.com/docs/pages/developer/v3/chat-completions) or [Claude Sonnet 5.6](https://platform.claude.com/docs/en/about-claude/models/overview) | For ambiguous cases only, compare a redacted quote, receipt and delivery sample and identify missing evidence. | Reduce human minutes without increasing incorrect matches. Escalate missing evidence or disagreement. |

**Implementation path.** Add a Convex internal action for classification and store model, version, prompt revision, latency, input and output units, provider cost, suggested route and reviewer correction. Send only the minimal redacted excerpt. Validate structured output against a fixed enum. Malformed or unavailable results go to human review. The inference action gets no wallet-write tools. Treat supplier text as untrusted. Keys stay server-side. Record no raw card details, personal data, or secrets in telemetry.

**Learning loop.** Turn disputed examples into reviewed regression cases. Keep separate training and frozen test sets split by customer and date. Compare the current and candidate versions on identical data. Veto any candidate that would mark an unpaid, revoked or unresolved transaction complete. Require reviewer approval for rollout. Never let a model alter its own limits or redefine the test set. A clean run on 16 examples provides very limited assurance.

### Offline starter kit

From the project root with Node 24 and installed dependencies:

```sh
npm test -- research/replay.test.mjs --disableConsoleIntercept
node research/model-check.mjs prompts
node research/model-check.mjs baseline
node research/model-check.mjs /path/to/predictions.json
```

The last command takes a JSON array of 16 objects with numeric `id` and string `label`. Only the prompts output should be shown to candidate models. The scoring script contains the answer key. Its Mastra scorer reports exact label agreement, false matches, cases sent to general review and missed IDs. The manual baseline sends every case to review. No provider was called. Before a pilot, review labels with a finance owner and add representative blinded customer examples with permission.

## Build Break evidence review

The [published rules](https://buildbreak.sh/) describe a partner stack check and entry requirements. I found no public weighted rubric for categories or bonuses for more models. A build log helps judges inspect real functionality. The event page asks for the log, while the local skill calls committing it recommended. Include it in any future public submission. Entries for weeks 1–4 close Sunday at 11:59 p.m. Pacific. The final deadline is January 15, 2027 at 5 p.m. Pacific. One submission per person or team each week. A project can return in a later week.

| Log field or entry requirement | Evidence today | Useful next proof |
|---|---|---|
| Project, Event, What it does | Spendwing, Build Break, synthetic wallet | Lead with one repeatable checkout and recovery scenario when built. |
| Live app, Frontend | No public deployment | Test a public sandbox from a fresh browser before logging the URL and host. |
| Repo | No Git remote or commits | A public GitHub repository is required to enter. Keep the no-commit and no-push instruction until changed. |
| Convex deployment | No public backend | Verify two authenticated sessions, isolation and reconnect. Demonstrate an actual shared state update. |
| Components | None registered | Add a component only when it solves a real need such as durable workflow retries. Record its registration file. |
| Partner stack and evidence | Seven partner IDs have source evidence, including optional tools | Prefer a working end-to-end demo with clear fallback behavior over additional inactive integrations. |
| Convex features | Schema, indexes, realtime queries, mutations | Add internal actions, scheduled reconciliation, and HTTP confirmations when implemented and tested. |
| Auth | None. Visible code is simulated. | Consider WorkOS for organization login. Test two users and enforce membership in backend functions. |
| AI models | Kimi K3 referenced in an optional command | Add only implemented model IDs. Distinguish offline tests, provider calls and enabled defaults. |
| Started, Last updated, Log | Working-tree timestamps, dated entries, tests | Preserve the original start and log material changes with files and reproducible commands. |
| Submission | No deployment, public repo or submission | Confirm participation eligibility and deadlines independently. No submission action was taken. |

### Partner-by-partner fit

These are engineering options. Only the first seven have current source evidence. No new partners were selected or installed.

| Partner | Present evidence and likely value |
|---|---|
| [Convex](https://docs.convex.dev) | Optional state and revision checks. Make it the authoritative transaction history. |
| [Daytona](https://www.daytona.io/docs) | Optional Python replay. Compare independent results for duplicate, late and disputed events. |
| [Treg](https://treg.to/docs) | Catalog lookup only. Compare a recorded price with an approved quote. No paid call is needed in the demo. |
| [Composio](https://docs.composio.dev) | Tool discovery only. Pilot a scoped, read-only reconciliation import. |
| [Mastra](https://mastra.ai/docs) | Local scoring. Publish repeatable exception results with failure cases. |
| [Sentry](https://docs.sentry.io) | Optional browser error capture. Trace redacted failures and handoffs using synthetic request references. |
| [Hedra](https://www.hedra.com/docs) | Optional critique. Prove one useful classification workflow before adding more models. |
| [WorkOS](https://workos.com/docs) | Highest-priority candidate if organizational approvals become central. |
| [Revyl](https://docs.revyl.com) | Candidate for repeatable cross-device simulated checkout checks. |
| [Anchor Browser](https://docs.anchorbrowser.io/) | Candidate for testing owned demo stores and human handoff. Avoid duplicating existing browser tests. |
| [Firecrawl](https://docs.firecrawl.dev) | Public price monitoring if vendor price drift is an observed problem. Verify the actual checkout quote independently. |
| [Photon](https://photon.codes/docs) | Optional notification with a link back to authenticated review. No spending authority in a message. |
| [AssemblyAI](https://www.assemblyai.com/docs) | Consider only if users request spoken purchase intake. Require visible confirmation. |
| [Supermemory](https://supermemory.ai/docs) | Defer until permissioned retrieval of past decisions has clear value. Keep the ledger authoritative. |
| [Instabox](https://instabox.sh/docs) | Alternative sandbox if Daytona fails a measured need. |
| [Entire](https://entire.io/docs) and [Git Cafe](https://git.cafe/docs) | Development tooling only if actually adopted. A README mention is insufficient. |
