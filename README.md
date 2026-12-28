# Spendwing

Spendwing is a checkout and agent wallet prototype. The sandbox uses fictional payment methods, sample addresses, and simulated balances. The illustrative verification code appears in the dialog. Sample checkout sends no email and issues no cards or payments. Production sign-in uses GitHub through Convex Auth.

[Live Spendwing](https://spendwing.joshwilliams-research.workers.dev/) · [Synced invoice lab](https://spendwing.joshwilliams-research.workers.dev/lab) · [Try the guest demo](https://auptic.github.io/spendwing/) · [Open the invoice lab](https://auptic.github.io/spendwing/lab/) · [Build Break log](hackathon.md)

The GitHub Pages build runs entirely in your browser. It omits the development backend, AuthKit client and Sentry reporting. The Cloudflare site supports both guests and authenticated accounts. Open the wallet or invoice lab to sign in. GitHub requests read-only profile and email access. Cloud workspaces are separate from browser samples.

## Buy for me

Open `#order` on a Worker build, compare headphones with a $100 cap and choose **Practice · Buy for me at Local Audio**. Spendwing uses the default delivery option, checks the $84 total against the cap and sample policy, submits once and checks the merchant receipt. Try $83.99 to see tax block the purchase. The separate Review button keeps manual approval available.

For live audio purchases at `#purchase`, leave `LINK_DELEGATED_ENABLED` unset until the hosted Link and UCP requirements below are met and the OAuth client has delegated approval access. Verify in an authorized test environment before setting it to `true`. A buyer chooses one seller and item within five minutes. That action shares saved details and authorizes one immediate purchase with default shipping, subject to the existing Link policy and available USD balance. An unsuccessful policy check never switches to a card. On a timeout check order status and reconcile with Link and the merchant before starting another order.

External agents with a configured Link policy can use `node scripts/link.mjs buy CHECKOUT policy EXACT_USD_TOTAL SHIPPING_ID` after reviewing a draft under explicit one-order authorization. The public guest MCP and Shopify guest flow still issue unpaid checkout links only.

## Ask Spendwing

The homepage **Buy for me** button opens `#ask`. When Shop is unavailable the first screen explains guest checkout and offers a fictional order. With direct checkout enabled, a buyer can connect Shop. For an approved app with [Shop spend permissions](https://shop.dev/docs/spend-permissions), the initial screen also offers optional setup before shopping. The shopper sets a nonrenewing total USD allowance for participating stores and approves in Shop. A pending request never authorizes payment.

For eligible catalog items, the buyer selects a specific offer and presses **Buy for me** with the displayed maximum total. Searching and selecting cannot spend. The Worker consumes a session-bound, five-minute ticket, rechecks the permission and listing, and submits once only if the total fits and the payment method is unambiguous. The merchant can require handoff. An unknown result requires reconciliation before any new order. The app displays a receipt only after Shop returns a completed checkout and order ID.

Keep `SHOP_DELEGATED` unset until the approved client has been tested with an authorized test account. Confirm the actual account fields, permission approval URL origin, Shop Pay instrument IDs and escalation behavior. Use `SHOP_DELEGATED=enabled` in addition to the direct checkout setup below to expose this flow. Run `npm test`, `npm run build` and `node scripts/ask-buy-smoke.mjs` for provider-free checks on desktop and mobile. These fixtures do not establish production eligibility.

Open [Ask Spendwing](https://spendwing.joshwilliams-research.workers.dev/#ask) without signing in or connecting an agent. Try “Find a travel backpack under $100”, then “Show me black ones.” Select a card and choose **Try approval without paying**. Select the fictional card and choose **Approve practice purchase**. This browser-only simulation uses the listed price with sample zero tax and shipping. For a real unpaid cart, choose **Prepare Shopify checkout** instead. Use **Back to conversation** to refine the results.

Ask Spendwing searches Shopify’s [Shop MCP](https://shopify.dev/docs/agents/shop-mcp) as a guest. The site sends a product query, US locale and price limit to Shopify and displays up to four USD offers with their specific options. It checks the exact variant ID, merchant, options and price again before preparing a single-item checkout. Product coverage depends on catalog availability. Payment, delivery and order confirmation stay with the merchant. The separate audio comparison and downloadable skill still focus on JLab and Skullcandy.

### Shop Pay activation

The Spendwing catalog covers in-stock Shopify products. Guest search currently uses Shop MCP independently. Organization-level Shop Pay is on. The deployed Worker keeps authenticated checkout off by default.

1. After Shopify verifies the organization owner, register Spendwing under Agent identities. Confirm support for authorization code with PKCE, client_secret_post, scope `personal_agent`, resource `https://mcp.shop.com` and callback `https://spendwing.joshwilliams-research.workers.dev/oauth/shop/callback`. See [Shop authentication](https://shop.dev/docs/authentication).
2. Store `SHOP_CLIENT_ID` and `SHOP_CLIENT_SECRET` with Wrangler secret prompts in the spendwing Worker. Never expose them through Vite, chat, or source control. Check Shopify approval for [complete_checkout](https://shop.dev/docs/checkout) separately. Keep `SHOP_DIRECT` unset until confirmed. Direct checkout alone does not request standing spend permission.
3. Run `npm test` and `npm run lint`. Test with an authorized non-production client before public activation. Confirm the payment method display fields, summary and merchant handoff against actual responses. A client without approval or a merchant requiring escalation must never be treated as paid.
4. Set the Worker secret `SHOP_DIRECT` to `enabled` for activation. Confirm `/oauth/shop/status` returns enabled with a disconnected new session. Removing that secret disables authenticated checkout. Sign-in lasts up to 25 minutes. Disconnect clears the local Shop session. Manual checkout requires a separate method choice and approval within five minutes. If the outcome is unknown, check Shop and the merchant before trying another order.


The Worker sends the shopping message and prior query, category, store, color and budget filters to Cloudflare Workers AI for structured interpretation. No chat log is saved by Spendwing. Keep personal data out of messages. Price ranking and checkout validation use current store data. A per-IP limit of 12 requests per minute and 250 AI calls per UTC day across the site limit usage. Basic search remains available when inference is unavailable. The optional external agent setup is separate.

## Hosted Spendwing shopping

Open [Spendwing](https://spendwing.joshwilliams-research.workers.dev/#order) in a browser. No CLI, credentials or installation are required. Compare headphones at $100 and select Local Audio with delivery today. Approving creates a $99 practice receipt. Start over and choose Express Audio with delivery today to see the budget block. Switch to Friday to decline a $100 request. Each browser has a separate temporary practice session. Fictional sellers and approvals use the same server order logic as the hosted wallet integration. No Stripe request, charge or shipment occurs in practice.

### Hosted Link Agent Wallet

Open [Connect Link wallet](https://spendwing.joshwilliams-research.workers.dev/#purchase) on the production Worker. The browser session is independent of the invoice lab and the downloadable CLI. OAuth returns to exactly `https://spendwing.joshwilliams-research.workers.dev/oauth/link/callback`. Leave this path under Worker routing and keep callback query strings, cookies and request bodies out of analytics, logs and error reports.

1. Wait for **Approved** on Spendwing’s application. Use only the integration credentials from that application. With the project’s Wrangler and Spendwing Cloudflare account, use the interactive hidden prompts below. Keep secrets out of chat, shell history, client builds and the downloadable skill.

   ```sh
   npx wrangler secret put LINK_CLIENT_ID --name spendwing
   npx wrangler secret put LINK_PUBLISHABLE_KEY --name spendwing
   npx wrangler secret put LINK_CLIENT_SECRET --name spendwing
   npx wrangler secret put LINK_ENABLED --name spendwing
   ```

2. Enter `true` for the final flag only when the other three secrets are installed. Keep `LINK_UCP_ENABLED` absent or false. Test with a consenting account in a fresh browser. Cancel once, then authorize and reload. Confirm the second browser stays disconnected, checkout stays locked, and **Disconnect wallet** removes access. No payment or address sharing is needed for this check.
3. The separate [UCP gateway](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet/ucp-checkout) requires an invitation. Only after Stripe confirms eligibility, use `npx wrangler secret put LINK_UCP_ENABLED --name spendwing` with value `true`. Verify a read-only live catalog search before offering checkout. Reconcile any uncertain submissions with the seller before starting another purchase. Never use a real order as a smoke test.
4. To pause purchases set `LINK_UCP_ENABLED` to `false`. To stop wallet connections as well, set `LINK_ENABLED` to `false`. Keep credentials installed so existing sessions can revoke on expiry.

The Worker requests only `payment_methods.agentic`. It checks one-time state and S256 PKCE, expires pending flows after ten minutes, and stores credentials in a per-browser SQLite Durable Object. Only a Secure HttpOnly host cookie reaches the browser. Sessions end one hour after starting authorization. Token rotation happens on use within the last minute of access-token validity. Disconnect and expiry remove local access and revoke the refresh token, with bounded retries for provider outages.

For an offline integration test with Node 24, run `npm test`, then `npx wrangler deploy --dry-run --outdir .wrangler/oauth-test` and `node scripts/oauth-runtime.mjs .wrangler/oauth-test/film-worker.js`. The runtime test substitutes the OAuth provider and exercises two real local Durable Objects without a buyer account.


## Two-minute judge walkthrough

1. Open the [guest demo](https://auptic.github.io/spendwing/) without signing in. Choose **Watch the film** for the captioned introduction or **Try checkout** to buy the sample notebook. Switch stores to see the wallet reuse your choices.
2. Open the [guest invoice lab](https://auptic.github.io/spendwing/lab/) and select **Integrations → What if invoice scores drift?** Set the threshold to 74 and move the score shift from 0 to +10. Watch false approvals rise from zero to nine. The [benchmark guide](STACK_SHOWCASE.md) explains how to reproduce the results.
3. To test cross-session saving with Convex, use the [Cloudflare app](https://spendwing.joshwilliams-research.workers.dev/) and sign in with GitHub.

## Shopping

[Try the film sandbox](https://spendwing.joshwilliams-research.workers.dev/#trip) compares three fictional offers with a Wednesday delivery deadline. This separate browser-local $100 trip wallet saves one receipt until reset. No funds move.

[Live checkout](https://spendwing.joshwilliams-research.workers.dev/#shop) compares US noise-canceling headphones and earbuds from JLab and Skullcandy. Choose **Find the best price**, review a product and prepare an unpaid checkout. The Worker checks current inventory and price, then calls Shopify UCP directly. State and ZIP are optional and go to the selected seller if provided. The displayed estimate only includes amounts returned by the merchant. Spendwing blocks handoff above budget. Confirm delivery, final total and payment on the store’s checkout page. Spendwing cannot enforce the limit there or confirm a purchase. The static guest site uses merchant cart links.

### Let an agent shop

Connect a Streamable HTTP client to `https://spendwing.joshwilliams-research.workers.dev/mcp`. No Stripe login or CLI is needed. Ask “Compare noise-canceling headphones under $100 at JLab and Skullcandy. Show the best offer from each.” The agent calls `compare_offers` with category and budgetUSD. Select a product and ask “Prepare this checkout and send me the private Spendwing review link. Do not pay.” The agent passes the exact name and review URL to `prepare_checkout`. Open the link privately within ten minutes and select **Review agent checkout**. This retrieves the cart once. Stop at the store before payment for a no-spend walkthrough. No payment or order submission tool is exposed.

Run `node .agents/skills/spendwing-checkout/scripts/shop.mjs headphones 100` for live review links. Use `earbuds` for the other category. This command requires Node 22+ and internet access. Run `sh scripts/package-skill.sh` after changing either skill script.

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

## Stripe Link agent checkout

The downloadable skill includes a Node 24 Link CLI integration. From .agents/skills/spendwing-checkout, run `npm ci --ignore-scripts`, then `node scripts/link.mjs connect` to connect a local wallet. Verify with `node scripts/link.mjs check`. This runs one read-only live headphones search after authentication. A catalog result of `available` confirms search access only. If access is unchecked or unconfirmed, use manual merchant links. See [the agent instructions](.agents/skills/spendwing-checkout/SKILL.md) for the order sequence. The downloadable skill keeps its local Link credentials separate from the hosted wallet. Merchant review links remain a separate manual option.

The [Stripe UCP gateway](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet/ucp-checkout) requires an invitation. Only use current catalog seller and SKU pairs. A Spendwing budget covers one order, including shipping and taxes. Automatic approvals require the shopper's [Link balance and approval policy](https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet/balance-and-approval-policies) on an eligible registered client. The default device connection does not grant automatic approval. Use a trusted token manager for the registered client's Link CLI session. Never put access tokens in the project or browser.

Run `node --test link.test.mjs` and `node fixture.mjs` in the skill folder to exercise budget checks and a local simulated merchant. A successful simulation does not establish live purchasing access.

### Personal Shop prototype

This machine can use the [official Shop CLI](https://shop.dev/docs/cli) separately from the hosted app. Use Node 24.5+ and run these commands from the project root. The CLI and bundled skill stay in an ignored local folder. The dedicated sign-in stays outside the project.

```sh
npm install --prefix .shop-agent.local --ignore-scripts --save-exact @shopify/shop@1.4.0
export SHOP_AUTH_FILE="$HOME/.config/spendwing-personal/shop.json"
SHOP=.shop-agent.local/node_modules/.bin/shop
"$SHOP" skill --install --dir "$PWD/.shop-agent.local/skill"
"$SHOP" account login --wait 0 --device-name "Spendwing Personal"
# After checking the code on Shop, finish the pending sign-in.
"$SHOP" account login --wait 90
node scripts/shop-personal.mjs status
node scripts/shop-personal.mjs search "travel backpack" 100
node scripts/shop-personal.mjs dry-run
```

The helper reports availability without printing account data. Both checkout previews use fictional data and send no requests. A real transaction requires a separate buyer instruction, exact item and seller, delivery terms and a maximum including tax and shipping. Consult the installed skill's transaction guidance. A sign-in, advertised tool or successful dry run does not establish permission to pay. Disconnect with `"$SHOP" account logout` in the same shell with the dedicated auth path set. Never copy the personal credential to the Worker.
