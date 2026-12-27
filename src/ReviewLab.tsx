import { useState } from "react";
import { usd, type Run } from "../convex/engine";
import { LocalVoice } from "./Brief";
import { holdout, stats } from "./holdout";
import { wing } from "./Brand";

function Walkthrough({ run }: { run: Run }) {
  const [index, select] = useState(0);
  const held = run.rows.filter((r) => !r.paid);
  const row = held[index];
  if (!row) return <p>All invoices passed in this run.</p>;
  const original = run.rows.find((r) => r.invoice === row.invoice);
  const reason =
    row.reason === "Duplicate invoice"
      ? "The same invoice appeared in cycle " + original?.id + "."
      : row.reason === "Above payment cap"
        ? "The amount exceeds the " + usd(run.policy.limit) + " cap."
        : row.reason === "Low match score"
          ? "The match score was " +
            row.match +
            ", below the required " +
            row.threshold +
            "."
          : "Only " +
            usd(run.policy.budget - row.spent) +
            " remained after fees.";
  const caption =
    "Cycle " +
    row.id +
    ". " +
    row.vendor +
    " requested " +
    usd(row.amount) +
    ". " +
    reason;
  return (
    <div className="walk">
      <div key={index} className="scene">
        <svg viewBox="0 0 100 88" aria-hidden="true">
          <path
            d="M16 42Q12 9 52 11Q87 10 84 47L77 73Q51 86 23 73Z"
            fill="#77e9c6"
          />
          <rect x="22" y="23" width="56" height="29" rx="14" fill="#131c27" />
          <g fill="#fff">
            <circle cx="39" cy="37" r="4" />
            <circle cx="61" cy="37" r="4" />
          </g>
          <path
            transform="translate(38 55) scale(.6)"
            d={wing}
            fill="#164442"
          />
        </svg>
        <div aria-live="polite">
          <small>
            HOLD {index + 1} OF {held.length}
          </small>
          <h3>{row.reason}</h3>
          <p>{caption}</p>
        </div>
      </div>
      <div className="buttons">
        <button disabled={!index} onClick={() => select(index - 1)}>
          Previous
        </button>
        <button
          disabled={index === held.length - 1}
          onClick={() => select(index + 1)}
        >
          Next hold
        </button>
        <LocalVoice key={index} text={caption} />
      </div>
    </div>
  );
}
export function ReviewLab({ run }: { run: Run }) {
  const [labels, set] = useState<boolean[]>([]);
  const sample = holdout[labels.length];
  const results = stats(run.threshold, labels);
  return (
    <>
      <details className="review">
        <summary>Walk through held invoices</summary>
        <Walkthrough run={run} />
      </details>
      <details className="review">
        <summary>Independent review · six new invoices</summary>
        <p>
          Match the purchase order to the invoice. Both the reference and amount
          must agree. Scores stay hidden until you finish. These examples never
          train the agent.
        </p>
        {sample ? (
          <div aria-live="polite">
            <small>
              CASE {labels.length + 1} OF {holdout.length}
            </small>
            <div className="integration">
              <b>Order</b>
              {sample.order} · {usd(sample.expected)}
            </div>
            <div className="integration">
              <b>Invoice</b>
              {sample.ref} · {usd(sample.amount)}
            </div>
            <div className="buttons">
              <button onClick={() => set([...labels, true])}>Match</button>
              <button onClick={() => set([...labels, false])}>Mismatch</button>
            </div>
          </div>
        ) : (
          <>
            <h3>Human review · {results.correct}/6 correct</h3>
            <p>
              At threshold {run.threshold}, the classifier passed{" "}
              {results.falsePass} mismatches and held {results.falseHold} valid
              matches. This small exercise does not change the validation score.
            </p>
            {holdout.map((item, i) => (
              <div key={i} className="integration">
                <b>
                  Case {i + 1} · {item.score}
                </b>
                Expected {item.valid ? "match" : "mismatch"} · You chose{" "}
                {labels[i] ? "match" : "mismatch"} · Agent{" "}
                {item.score >= run.threshold ? "passed" : "held"}
              </div>
            ))}
          </>
        )}
        {labels.length > 0 && (
          <button onClick={() => set([])}>Start over</button>
        )}
      </details>
    </>
  );
}
