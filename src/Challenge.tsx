import { useState } from "react";
import type { Run } from "../convex/engine";
import { stress, summary } from "./stress";
import { observe } from "./monitor";

export function Challenge({ run }: { run: Run }) {
  const [result, set] = useState<ReturnType<typeof stress>>();
  const [error, warn] = useState(false);
  async function load(file: File) {
    set(undefined);
    warn(false);
    try {
      const accepted = await observe("challenge", false, async () => {
        if (file.size > 16384) return false;
        const contents = await file.text();
        try {
          const report = JSON.parse(contents);
          const stats = summary(run);
          if (
            !stats.cycles ||
            report.version !== 1 ||
            report.policy?.budget !== run.policy.budget ||
            report.policy?.limit !== run.policy.limit ||
            report.model !== "kimi-k3" ||
            Object.entries(stats).some(([k, v]) => report.stats[k] !== v)
          )
            throw Error();
          set(stress(run, report));
          return true;
        } catch {
          return false;
        }
      });
      warn(!accepted);
    } catch {
      warn(true);
    }
  }
  return (
    <section className="challenge">
      <h2>Hedra challenge</h2>
      <p>
        Export a run from Ledger, then generate six synthetic cases in your
        terminal. Import the result to compare the starting and learned
        thresholds. Your policy stays unchanged.
      </p>
      <code>
        npm run --silent review -- challenge run.json &gt; challenge.json
      </code>
      <label>
        Import challenge JSON
        <input
          type="file"
          accept=".json"
          disabled={!run.rows.length}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void load(file);
            e.target.value = "";
          }}
        />
      </label>
      {!run.rows.length && <p>Run a cycle to enable import.</p>}
      {error && (
        <p role="alert">
          Invalid report or different run. Generate a report for this run.
        </p>
      )}
      {result && (
        <>
          <h3>
            Agreement with model labels · {result.before}/6 at {result.initial}{" "}
            → {result.after}/6 at {run.threshold}
          </h3>
          <p>
            Hypothetical labels only. This tests the match rule in isolation.
            The benchmark score and payment checks are unchanged.
          </p>
          {result.rows.map((c) => (
            <div className="integration" key={c.match}>
              <b>Match {c.match}</b>
              <span>Label · {c.verified ? "verified" : "unverified"}</span>
              <span>
                {c.initialPass ? "Pass" : "Hold"} → {c.pass ? "Pass" : "Hold"}
              </span>
              <strong>{c.pass === c.verified ? "Agrees" : "Mismatch"}</strong>
            </div>
          ))}
        </>
      )}
    </section>
  );
}
