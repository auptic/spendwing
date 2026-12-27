# Spendwing

Spendwing is a checkout and agent wallet prototype. The sandbox uses fictional payment methods, sample addresses, and simulated balances. The illustrative verification code appears in the dialog. Sample checkout sends no email and issues no cards or payments. Production sign-in uses GitHub through Convex Auth.

[Live Spendwing](https://spendwing.joshwilliams-research.workers.dev/) · [Synced invoice lab](https://spendwing.joshwilliams-research.workers.dev/lab) · [Try the guest demo](https://auptic.github.io/spendwing/) · [Open the invoice lab](https://auptic.github.io/spendwing/lab/) · [Build Break log](hackathon.md)

The GitHub Pages build runs entirely in your browser. It omits the development backend, AuthKit client and Sentry reporting. The Cloudflare site supports both guests and authenticated accounts. Open the wallet or invoice lab to sign in. GitHub requests read-only profile and email access. Cloud workspaces are separate from browser samples.

## Two-minute judge walkthrough

1. Open the [guest demo](https://auptic.github.io/spendwing/) without signing in. Choose **Watch the film** for the captioned introduction or **Try checkout** to buy the sample notebook. Switch stores to see the wallet reuse your choices.
2. Open the [guest invoice lab](https://auptic.github.io/spendwing/lab/) and select **Integrations → What if invoice scores drift?** Set the threshold to 74 and move the score shift from 0 to +10. Watch false approvals rise from zero to nine. The [benchmark guide](STACK_SHOWCASE.md) explains how to reproduce the results.
3. To test cross-session saving with Convex, use the [Cloudflare app](https://spendwing.joshwilliams-research.workers.dev/) and sign in with GitHub.

## Try the wallet

Use Node 24, run `npm ci` and `npm run dev -- --host 127.0.0.1 --port 5173 --strictPort`, then visit http://127.0.0.1:5173/.

1. Choose Try checkout, select a sample profile and enter the simulated inbox code. Save your sample payment and shipping defaults.
2. Buy the $18 notebook, then choose Try another store. Confirm that the same details appear for the $16 coffee. Reopening a receipt does not debit the wallet twice.
3. Open Agent payments. Approve a $24 compute budget. Run two $12 tasks. Each creates a separate receipt and simulated virtual reference. Compare this with the individually reviewed $36 inference request, which exceeds the initial $25 agent limit.
4. Change the default payment method or agent limit to cancel active grants. Review activity in Wallet. Sign out to switch sample profiles.

The $100 demo balance and saved choices are browser-local until you sign in to a separate cloud workspace. Sample profiles are device-specific. The remember option persists the sample session. This is a UI simulation with no production account security. Never enter real credentials. Budget runs are triggered in the demo. External skill links always require individual review.

## Reference scope

[Stripe's Link checkout documentation](https://docs.stripe.com/payments/link) describes saved payment and address details and verification. [Link for agents](https://link.com/agents) describes one-off approvals and budgets. Spendwing models those interactions on two simulated stores. Production parity would require identity and account recovery, cross-device recognition, secure payment credentials, issuer and bank connections, merchant integrations, real authorization and settlement, refunds, disputes, and permissioned financial insights. A successful demo receipt cannot authorize fulfillment.

## Future explainer draft

“Spendwing saves your checkout details so you can pay without filling out the same form again. When your AI agent needs to buy something, approve one purchase or set a budget. You can see every order in your wallet.”

## Skill setup

The project includes [OpenAI Codex](https://developers.openai.com/codex/skills/) and [Claude Code](https://code.claude.com/docs/en/skills) skill paths. For another project, extract public/spendwing-checkout.zip under .agents/skills/ or .claude/skills/ respectively. Keep the local Spendwing server running on the same machine. The script needs Node 22+.

Try “Use spendwing-checkout to prepare a simulated compute purchase and show me the review link.” The standalone equivalent is `node .agents/skills/spendwing-checkout/scripts/checkout.mjs compute`. Other options are search and inference. Reuse the original link for retries. The browser does not send a receipt back to the agent. Rebuild the ZIP with `sh scripts/package-skill.sh`.

## Invoice learning lab

Open /lab for the separate invoice approval simulation. The demo begins with five computed cycles. Run three more, open a decision, then export the ledger. Policy starts a new run and replaces the current history.

Each cycle spends synthetic credits, evaluates three candidate match thresholds on generated labels, and accepts a change only if validation improves. A win expands the next search step. A rejection shrinks it. The validation set is reused, so this score measures tuning on the simulation only. The agent cannot change the spending limits, duplicate rule, or evaluator. At most 100 cycles run. The ledger is reconstructed deterministically. It is not a financial system of record.

### Score drift stress test

Open Integrations to compare the learned rule with a trial threshold across 2,121 scenarios. [Follow the demo and reproduce the benchmark](STACK_SHOWCASE.md). Run `node scripts/review.mjs drift run.json` for local Mastra scoring or `node scripts/review.mjs replay-local run.json` for the Python 3 cross-check.

## Cloud development

The deployed production backend uses the Convex Auth core and GitHub components. Register an OAuth app for each new deployment with an exact callback at `<CONVEX_SITE_URL>/oauth/github/callback`. Configure `AUTH_GITHUB_CLIENT_ID`, `AUTH_GITHUB_CLIENT_SECRET` and the exact frontend origin `SITE_URL` on that Convex deployment. Keep the secret on the backend. Run `npx convex dev --once --typecheck enable` against a development deployment configured for GitHub. Set VITE_CONVEX_URL to that deployment and omit VITE_WORKOS_CLIENT_ID.

The existing WorkOS development instance still runs its earlier backend. Its legacy frontend path is available only in Vite development with VITE_WORKOS_CLIENT_ID configured. Use a separate GitHub development deployment to avoid replacing that instance. Production never uses the development identity provider.

Sign in from the wallet or /lab. Save a change, reload and verify it in a second session with the same identity. Sign out and verify that a different account has an independent workspace. Guest data stays on the device. Cloud queries and mutations use the verified identity. Sample codes cannot grant cloud access. Narration also requires an explicit reviewer allowlist.

Set VITE_SENTRY_DSN for browser and operator diagnostics and SENTRY_DSN separately on Convex for server monitoring. Set SENTRY_ENVIRONMENT to production before enabling server monitoring in production. The existing five-minute Sentry monitor targets development. See the partner roadmap for release verification. Keep all private credentials out of VITE_* variables.

## Operator commands

Use Node 24 and supply credentials through the operator shell or ignored .env.operator.local. Never expose them as Vite variables. The dashboard does not invoke these commands. External providers may charge independently of the simulated budget.

- `npm run review -- score run.json` checks the export against a replay and scores each cycle locally with Mastra.
- `npm run review -- catalog` searches the public Treg catalog for OCR tools. No purchase.
- `npm run review -- tools` lists Stripe tool metadata through Composio using COMPOSIO_API_KEY.
- `npm run review -- payment run.json` creates a test PaymentIntent for the last approved cycle only if it is the final row. Requires STRIPE_TEST_KEY with test PaymentIntent write access. Equivalent runs reuse the same idempotency key. This models a charge with a test card, not a vendor payout. No fulfillment.
- `npm run review -- replay run.json` uses DAYTONA_API_KEY to provision an ephemeral Python sandbox and verify both error counts across all 2,121 scenarios and the last score. May incur compute charges.
- `npm run review -- critique run.json` uses HEDRA_API_KEY for a model suggestion based on aggregate metrics only. May incur inference charges. Suggestions never execute.

Run `npm test`, `npm run lint` and `npm run build` for verification.

With Chrome installed and the local server running, use `node scripts/checkout-smoke.mjs` to verify desktop and mobile checkout.

## Hedra and Sentry

See the [partner roadmap and runbook](PARTNER_ROADMAP.md) for the six-case challenge, voice catalog, estimates, narration, job recovery, Sentry configuration and local verification. The lab imports reports under Integrations. Paid requests stay in the operator CLI.
