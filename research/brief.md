# Spendwing | Where agent payments break

**27 December 2026 · Product research and pilot proposal**

**Recommendation.** Keep the wallet as the foundation. Test whether companies that sell AI-generated research will pay to know what every accepted report cost, recover from ambiguous charges, and prevent duplicate purchases. A good first conversation is with a founder or finance lead at a research software company that pays for search, company records, and model inference across multiple vendors. Pair them with the engineer who owns retries.

This is desk research and a local simulation. It establishes use and plausible pain. It does not establish that this buyer segment will purchase Spendwing. No interviews, customer accounts or real money were involved.

## What happens when someone asks an agent to buy

| Workflow | Current evidence | Failure to investigate |
|---|---|---|
| Shop for a product | Forter observed purchases in physical goods, delivery, digital services and travel. Personal assistants accounted for 77% of agent orders by mid-October, up from 1% in early August. [Forter network data](https://www.forter.com/blog/agentic-transaction-data/) | An agent can miss a requirement, hit a bot check or need a person to authenticate. Distinguish lost checkout from an issuer decline. |
| Buy tools for a job | [Stripe Projects](https://stripe.com/blog/stripe-projects-adds-new-agents-providers-developer-controls) allows provisioning with provider-specific limits. [AWS AgentCore](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments.html) describes paying for APIs, research data and MCP services. | A paid call can time out, return stale data, or get repeated by a second agent. Product availability is not a measure of adoption. |
| Pay a supplier | [Oracle payments strategist Chris Adams](https://www.mastercard.com/mea/en/news-and-trends/stories/2026/agentic-ai-commercial-payments.html) describes matching invoices, orders and receipts and choosing payment timing. | Approvers want exceptions surfaced, terms honored, and evidence for reconciliation. This is expert direction, not measured savings. |

Two field reports illustrate the handoff. One [Claude user’s gift-buying test](https://www.reddit.com/r/ClaudeCode/comments/1rxc0jp/i_gave_my_ai_agent_a_debit_card_and_told_it_to/) stalled at login, bot checks and an embedded payment form. A [builder in an agent-payments discussion](https://www.reddit.com/r/AI_Agents/comments/1tt63lu/has_anyone_actually_used_an_agent_to_make_payments/) reported needing a human for 3-D Secure. Treat these anecdotes, some from vendors, as interview leads. Preserve required verification and resume only after the person completes it.

## Is this a large problem today?

- **Early adoption.** [Forter](https://www.forter.com/blog/agentic-transaction-data/) estimated about one in 10,000 orders on its network was agent-placed, even as daily counts grew 25-fold versus the first half of 2026. This is a vendor network estimate, not a global market share. [Stripe](https://stripe.com/blog/helping-personal-agents-shop-more-intelligently-and-reliably-with-link) reported a 38-fold monthly rise in Link agent purchases in September without publishing a starting count in that post. Neither growth multiple establishes market size.
- **The bank sees only submitted payments.** [Cross River](https://www.crossriver.com/insights/what-millions-of-dollars-in-transaction-data-reveal-about-agentic-commerce) reviewed nearly $50 million of agentic purchase volume over six months. Excluding expired cards, agent and traditional decline rates were 12.5% and 12.2%. Return rates were 3.9% and 3.4%. The bank sample misses abandoned tasks and cannot tell whether an accepted purchase achieved the original goal.
- **Task failure can coexist with payment success.** [Visa’s study](https://investor.visa.com/news/news-details/2026/Visa-Releases-First-of-Its-Kind-Industry-Benchmark-for-AI-Shopping-Almost-Half-of-Test-Runs-Fail/default.aspx) tested 22 models on 15 shopping scenarios. Only 57.2% of runs met its requirements, which included uncovering unstated preferences. Of failed runs, 54% still ended in a purchase. These are controlled scenarios, not live card decline rates.
- **Buying information has a similar failure mode.** The [Agent Money Benchmark preprint](https://arxiv.org/abs/2611.28610) tested 12 models against simulated sellers and live-data questions. Nine encountered at least one seller trap. Repeat charges and above-list quotes made up 79% of scam events, not 79% of all transactions. The study motivates tests for quote drift, retries and usefulness. It does not estimate the frequency of abuse in production.

## Why finance would care

| Buyer | Value to test | Proof the buyer could take to a budget meeting |
|---|---|---|
| CFO or founder | Preserve margin on a fixed-price service when agents incur variable costs | Revenue and fully loaded variable cost per accepted report, by customer. Include calls for rejected reports. |
| Controller or AP lead | Spend fewer hours matching payments to approvals and delivered work | Unmatched charges at close, reviewer minutes, recovered duplicate charges, accounting export coverage |
| Treasurer | Use supplier terms and payment timing without losing control of cash | Early-payment discounts actually earned less funding costs, late fees avoided, and cash committed but unsettled |
| Merchant or payments lead | Recover legitimate checkout attempts that would otherwise stall | Successful paid and delivered orders per eligible attempt, including verification handoffs, refunds and disputes |

[Brex’s internal cost analysis](https://www.brex.com/journal/magpie-ai-cost-visibility-dashboard) describes stale pricing assumptions and missing vendor data. Allocating AI costs by customer informed margin and packaging decisions. This is a concrete adjacent pain. It is not proof that customers would buy an independent wallet. [Federal Reserve Governor Christopher Waller](https://www.bis.org/speeches/20261005-payments-age-ai-agents) identifies repeat orders with approved vendors and preset limits as a natural business use case. Delegated authority, liability and monitoring become more consequential as purchase values increase.

## Where another company can compete

| Existing capability | What to test beyond it |
|---|---|
| [Link](https://link.com/agents) has approval limits and virtual cards. [Stripe’s checkout updates](https://stripe.com/blog/helping-personal-agents-shop-more-intelligently-and-reliably-with-link) cover changed amounts, verification steps and eligible purchase protection. | Can the same task resume across agent sessions without approving a new order or losing context? |
| [Ramp](https://agents.ramp.com/) advertises agent identity, budget ownership, finance records and accounting sync. [AWS](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/payments.html) handles machine payment infrastructure. | Can a team using multiple providers attribute spend to the particular report sold to a customer? |
| [AgentClose](https://apibridge.cc/) explicitly markets payment, request, receipt and delivery matching. [402flow](https://402flow.ai/) tracks settlement separately from attempted payment. | Can a company show that a technically delivered result met a purchased quality requirement? Ask prospects to demonstrate what their current stack already does. |

**Specific pilot.** A customer orders a report with ten current, sourced company records. The agent may spend up to $5 on approved data sources. A provider times out after charging, another returns last year’s data, and a third completes the job. Charge all attempts to the same report. Resolve the unknown charge before retrying. Compare delivery against the agreed date range, required fields and sources. The customer or a trusted application event marks the report accepted. Record vendor performance and realized margin. Never let the purchasing model certify its own success.

## Evidence from Spendwing

Run `npm test -- research/replay.test.mjs --disableConsoleIntercept` under Node 24. This local experiment exercises the existing skill and wallet functions.

| Scenario | Demo receipts | Total simulated spend |
|---|---:|---:|
| First approved search request | 1 | $8 |
| Same request ID approved twice | 1 | $8 |
| Two generated search links, each approved | 2 | $16 |
| Two allowed tasks in a $16 budget | 2 | $16 |

The last two scenarios may represent legitimate purchases. The skill currently generates a new ID on each run. The wallet knows the request ID but lacks a persistent business task ID, expected deliverable, historical quote snapshot, and delivery evidence. It cannot distinguish a retry from a new task or calculate cost per accepted result. The user still approved both separate links. No unauthorized debit occurred.

## How to validate demand before building payment infrastructure

1. **Week one, founder.** Interview five teams that sell repeatable research or enrichment and five finance or platform leads at those companies. Ask for a walkthrough of one recent actual charge and its downstream result. Collect only redacted artifacts with permission.
2. **Week two, engineering.** Reconstruct 100 completed or failed jobs from at least two willing teams using read-only exports. Label charge status, accepted result, review minutes and refund status. Measure the proportion that cannot be matched and why. Leave ambiguous cases unresolved.
3. **Weeks three and four, founder and finance counterpart.** Compare a baseline and a shadow run on similar work. Run no live payments. Use [the calculator](pilot.html) and measure cash savings separately from time saved. Ask who can approve a recurring subscription and offer a paid, time-limited pilot.
4. **Decision rule, proposed.** Continue if at least two independent teams share evidence of recurring loss, both demonstrate measurable improvement without lower acceptance, and one commits to a paid pilot. If most work is already matched and recoverable costs are small, deprioritize the wallet expansion. A one-time pilot is not recurring revenue.

### Questions that expose the real bottleneck

- Show me the last job that stopped because the agent needed to buy something. What did a person have to do, and how long did it wait?
- After a timeout, how do you know whether you paid? What happens when a different agent resumes the task?
- Show me a paid result you rejected. Was the loss refunded, absorbed or billed to a customer?
- Which invoice line or ledger entry tells you the margin on that customer’s last job? Who reconciles the difference?
- If this problem disappeared tomorrow, what bill would shrink, what capacity would be freed, and who could fund the change?

**Illustration only.** At 10,000 tasks per month and $1 direct spend each, preventing half of an assumed 6% avoidable share saves $300. Two minutes saved on 500 reviews at $45/hour adds $750 of capacity. With $200 added inference and a hypothetical $299 subscription, net value is $551 including labor, but cash impact is negative $199 if payroll stays fixed. A cheaper deterministic check or routing only exceptions to a model could change that result. [Edit the inputs](pilot.html).

[See the product, model and Build Break plan](roadmap.md).
