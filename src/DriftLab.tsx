import { useMemo, useState } from "react";
import { sweep } from "./drift";

export function DriftLab({ threshold }: { threshold: number }) {
  const grid = useMemo(() => sweep(), []);
  const [trial, change] = useState(threshold);
  const [index, select] = useState(10);
  const current = grid[index][threshold],
    preview = grid[index][trial];
  const worst = Math.min(...grid.map((row) => row[trial].correct));
  return (
    <section className="drift">
      <small>STRESS TEST · 2,121 SCENARIOS</small>
      <h2>What if invoice scores drift?</h2>
      <p>
        Shift all 100 synthetic scores while keeping their labels fixed. Compare
        a trial threshold with the learned rule. This preview never changes the
        ledger.
      </p>
      <div className="drift-controls">
        <label>
          Score shift{" "}
          <b>
            {preview.shift > 0 ? "+" : ""}
            {preview.shift}
          </b>
          <input
            aria-label="Score shift"
            type="range"
            min="0"
            max="20"
            value={index}
            aria-valuetext={String(preview.shift)}
            onChange={(e) => select(e.target.valueAsNumber)}
          />
        </label>
        <label>
          Trial threshold <b>{trial}</b>
          <input
            aria-label="Trial threshold"
            type="range"
            min="0"
            max="100"
            value={trial}
            onChange={(e) => change(e.target.valueAsNumber)}
          />
        </label>
      </div>
      <div className="drift-bars" aria-hidden="true">
        {grid.map((row, i) => (
          <div key={i} className={index === i ? "selected" : ""}>
            <div style={{ height: row[trial].correct + "%" }} />
          </div>
        ))}
      </div>
      <div className="drift-axis">
        <span>−10</span>
        <span>Trial accuracy by shift</span>
        <span>+10</span>
      </div>
      <table aria-live="polite">
        <thead>
          <tr>
            <th>Rule</th>
            <th>Correct</th>
            <th>False passes</th>
            <th>False holds</th>
          </tr>
        </thead>
        <tbody>
          {[current, preview].map((row, i) => (
            <tr key={i}>
              <th scope="row">
                {i ? "Trial" : "Learned"} {row.threshold}
              </th>
              <td>{row.correct}%</td>
              <td>{row.falsePass}</td>
              <td>{row.falseHold}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Worst trial accuracy across all 21 shifts is <b>{worst}%</b>. A false
        pass accepts a mismatch. A false hold rejects a valid match. Payment
        limits still apply separately.
      </p>
      <button
        onClick={() => {
          change(threshold);
          select(10);
        }}
      >
        Reset preview
      </button>
    </section>
  );
}
