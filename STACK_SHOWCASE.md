# Spendwing · Can we trust a 99% match rate?

## Two-minute demo

1. In **/lab**, start with the standard five cycles and run three more. Export the run from Ledger. Open **Integrations → What if invoice scores drift?**
2. Leave the trial threshold at 74. Drag the score shift from zero to −10, then +10. The same 100 synthetic labels produce different errors.

| Shift | Correct | False passes | False holds |
| ---: | ---: | ---: | ---: |
| −10 | 89% | 0 | 11 |
| 0 | 99% | 0 | 1 |
| +10 | 91% | 9 | 0 |

3. At +10, move the trial threshold to 84. Compare it with the learned rule, then reset the preview. Compensating for a known uniform shift is easy. Real changes may vary by vendor or case. These 21 shifts reuse validation data and cannot establish real-world accuracy. A false pass is a classifier error. Duplicate, cap and balance checks still run separately.
4. Run the commands below on the export. Then try the blind six-invoice review to see a different set of examples. No slider movement persists, triggers a provider request or changes an approval.

## Reproduce locally

With Node 24, dependencies installed and Python 3 available, run from the project root.

```sh
node scripts/review.mjs drift run.json
node scripts/review.mjs replay-local run.json
node scripts/benchmark-drift.mjs
```

The CLI reconstructs the ledger before scoring. Mastra checks accuracy at the learned threshold for each shift. Python directly classifies every case at all 101 thresholds and 21 shifts. The verifier compares both error counts in every cell and checks the original run score at zero shift. Both implementations share synthetic input labels.

The browser groups cases into 101 score buckets once per shift, then moves each bucket from pass to hold. This needs 2,100 case visits and 2,121 bucket visits instead of 212,100 case visits. Scores clamp to 0–100. Equality passes. On Node 24.22.3 locally, 30 warmups and 300 measured runs gave median 0.091 ms versus 0.644 ms for direct counting, with p95 of 0.187 ms versus 0.905 ms. These timings cover grid computation only. Browser rendering, cloud throughput and provider latency need separate measurements.

## Stack decisions and next checks

| Component and documentation | What Spendwing uses | Next evidence to collect |
| --- | --- | --- |
| [React](https://react.dev/reference/react/useMemo) and TypeScript | Memoize the grid in the lab. Vite keeps the operator SDKs outside the browser entry point. | Profile slider rendering on a slower phone and check the production bundle on each release. |
| [Convex](https://docs.convex.dev/client/react/overview) | One reactive run state supplies the learned threshold. Slider changes stay local. | Open two sessions at the same revision. Race a cycle and reset, confirm one wins and both converge, then measure update latency. |
| [WorkOS](https://workos.com/changelog/convex-now-supports-workos-authkit) | AuthKit identifies the cloud owner. Guest simulation remains separate. | Repeat with a second identity and verify zero cross-account reads or writes. |
| [Mastra](https://mastra.ai/reference/evals/mastra-scorer) | A deterministic custom scorer checks 21 conditions without model calls. | Gate changes on exact agreement and report false passes and holds separately on fresh labeled cases. |
| [Daytona](https://www.daytona.io/docs/sandboxes) | The optional replay runs all cells in one ephemeral network-blocked Python sandbox. Only generated scores and labels enter the script. | With compute approval, run the replay command once, verify all pairs, record startup and execution times, and confirm deletion. Local Python passed. Hosted output size and cleanup remain unverified. |
| [Sentry](https://docs.sentry.io/platforms/javascript/guides/node/metrics/) | Existing action counts and duration distributions cover cycle saves. Preview changes produce no save events. | Compare p95 cycle latency and blocked writes during the two-session test. Inspect raw events for private fields. |
| [Hedra](https://www.hedra.com/docs/pages/developer/v3/webhooks) | Separate challenge and narration flows already support review. | After funding approval, narrate verified aggregates, compare every number, and test callback plus polling for one submission. Keep hypothetical model labels separate. |
| [Treg](https://treg.to/docs) | Read-only OCR catalog search. | Record candidate coverage and missing metadata before choosing a tool. Catalog presence says nothing about OCR accuracy. |
| [Composio](https://docs.composio.dev/reference/sdk-reference/typescript/tools) | Stripe tool discovery only. | Compare the required tool schema against a pinned version and flag changes without executing a payment tool. |
| [Stripe](https://docs.stripe.com/api/idempotent_requests) | Separate test-only PaymentIntent for the final approved cycle. | In test mode, verify one intent on an identical retry and zero attempts for held rows. No fulfillment. |

Prioritize the two-session Convex and WorkOS check next. It tests whether a stale reviewer can overwrite a newer decision, a failure the classifier benchmark cannot detect.
