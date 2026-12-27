import { DriftLab } from "./DriftLab";
import { ReviewLab } from "./ReviewLab";
import { Brief } from "./Brief";
import { Challenge } from "./Challenge";
import { observe } from "./monitor";
import { Mark as Loop } from "./Brand";
import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import {
  standard,
  simulate,
  accuracy,
  usd,
  type Policy,
  type Run,
} from "../convex/engine";
import {
  Play,
  SlidersHorizontal,
  ArrowUpRight,
  Wallet,
  ChevronRight,
  Download,
  ShieldCheck,
  X,
  Layers,
  Boxes,
  Activity,
  Cpu,
  CircleDot,
} from "lucide-react";
import "@fontsource-variable/manrope";

type State = { count: number; policy: Policy; revision: number };
type Row = Run["rows"][number];
const initial = { count: 5, policy: standard, revision: 0 };
export function Synced() {
  const state = useQuery(api.myFunctions.read, {});
  const update = useMutation(api.myFunctions.update);
  return state ? (
    <App
      remote={state}
      sync={(reset) => update({ revision: state.revision, reset })}
    />
  ) : (
    <main>Connecting to Convex…</main>
  );
}
function chart(run: Run) {
  const values = [accuracy(38), ...run.rows.map((r) => r.score)];
  const points = values.map((y, i) => [
    12 + (i * 570) / Math.max(1, values.length - 1),
    168 - (y - 50) * 3,
  ]);
  const line = points.map((p) => p.join(",")).join(" ");
  const [x, y] = points[points.length - 1];
  return (
    <svg
      className="chart"
      viewBox="0 0 600 203"
      role="img"
      aria-label={"Validation accuracy by cycle: " + values.join(", ")}
    >
      <defs>
        <linearGradient id="area" x2="0" y2="1">
          <stop stopColor="#58e8c1" stopOpacity=".25" />
          <stop offset="1" stopColor="#58e8c1" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[18, 68, 118, 168].map((n) => (
        <path
          key={n}
          d={"M12 " + n + " H582"}
          stroke="#30343e"
          strokeDasharray="4 5"
        />
      ))}
      <polygon points={"12,168 " + line + " " + x + ",168"} fill="url(#area)" />
      <polyline
        points={line}
        stroke="#62e5bd"
        strokeWidth="3"
        fill="none"
        strokeLinejoin="round"
      />
      {points.map(([a, b], i) => (
        <g key={i}>
          <circle cx={a} cy={b} r="3" fill="#60eac1">
            <title>
              Cycle {i} · {values[i]}%
            </title>
          </circle>
          {i % Math.ceil(values.length / 8) === 0 && (
            <text
              x={a}
              y="196"
              textAnchor="middle"
              fill="#9398a8"
              fontSize="13"
            >
              {i === 0 ? "Start" : "C" + i}
            </text>
          )}
        </g>
      ))}
      <circle cx={x} cy={y} r="11" fill="#64ecc1" opacity=".2" />
      <circle cx={x} cy={y} r="5" fill="#64ecc1" />
    </svg>
  );
}
const adapters = [
  ["Convex", "Optional realtime state and version checks", "VITE_CONVEX_URL"],
  [
    "Mastra",
    "Verify 21 score shifts locally",
    "npm run review -- drift run.json",
  ],
  ["Treg", "Read-only tool catalog lookup", "npm run review -- catalog"],
  ["Composio", "Discover available Stripe tools", "npm run review -- tools"],
  [
    "Stripe",
    "Test-mode payment simulation via API",
    "npm run review -- payment run.json",
  ],
  [
    "Daytona",
    "Verify all 2,121 scenarios in Python",
    "npm run review -- replay run.json",
  ],
  [
    "Hedra",
    "Test match scores or estimate a spoken summary",
    "npm run review -- estimate run.json",
  ],
  [
    "Sentry",
    "Errors, action traces, metrics and warnings",
    import.meta.env.VITE_SENTRY_DSN
      ? "DSN configured"
      : "Disabled · VITE_SENTRY_DSN",
  ],
];
export default function App({
  remote,
  sync,
}: {
  remote?: State;
  sync?: (p?: Policy) => Promise<boolean>;
}) {
  const [local, setLocal] = useState<State>(
    () => JSON.parse(localStorage.getItem("orbit-state") || "null") ?? initial,
  );
  const { count, policy, revision } = remote ?? local;
  const run = simulate(count, policy);
  const [tab, setTab] = useState("Overview"),
    [dialog, open] = useState<Row | "policy" | null>(null),
    [pending, busy] = useState(false),
    [error, warn] = useState("");
  const [filter, select] = useState("All");
  const canRun = count < 100 && simulate(count + 1, policy).rows.length > count;
  async function change(reset?: Policy) {
    busy(true);
    warn("");
    try {
      const saved = await observe(
        reset ? "reset" : "cycle",
        !!sync,
        async () => {
          if (sync) return sync(reset);
          const next = {
            policy: reset ?? policy,
            count: reset ? 0 : count + 1,
            revision: revision + 1,
          };
          localStorage.setItem("orbit-state", JSON.stringify(next));
          setLocal(next);
          return true;
        },
      );
      if (!saved) throw Error();
      open(null);
    } catch {
      warn("Could not save. Reload and try again.");
    } finally {
      busy(false);
    }
  }
  const paid = run.rows.filter((r) => r.paid);
  const fees = run.rows.reduce((s, r) => s + r.fee, 0);
  const list = run.rows
    .slice()
    .reverse()
    .filter(
      (r) =>
        tab !== "Ledger" || filter === "All" || r.paid === (filter === "Paid"),
    );
  function exportRun() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }),
    );
    a.download = "run.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <>
      <header>
        <div className="wrap bar">
          <strong>
            <Loop size={32} />
            Spendwing
          </strong>
          <nav>
            <a
              style={{ color: "inherit", textDecoration: "none" }}
              href={import.meta.env.BASE_URL}
            >
              Wallet
            </a>
            {["Overview", "Ledger", "Integrations"].map((t) => (
              <button
                key={t}
                className={t === tab ? "active" : ""}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </nav>
          <span className="badge">
            <CircleDot size={14} /> Sandbox
          </span>
        </div>
      </header>
      <main className="wrap">
        <section className="heading">
          <div>
            <small>
              <span className="dot" /> INVOICE AGENT &nbsp; / &nbsp;{" "}
              {remote ? "CONVEX" : "LOCAL DEMO"}
            </small>
            <h1>
              {tab === "Overview"
                ? "Agent overview"
                : tab === "Ledger"
                  ? "Payment ledger"
                  : "Integrations"}
            </h1>
          </div>
          <div className="buttons">
            <button onClick={() => open("policy")}>
              <SlidersHorizontal />
              Policy
            </button>
            <button
              className="primary"
              disabled={pending || !canRun}
              onClick={() => void change()}
            >
              <Play fill="currentColor" />
              {pending
                ? "Saving…"
                : canRun
                  ? "Run cycle"
                  : count === 100
                    ? "Run complete"
                    : "Budget limit"}
            </button>
          </div>
        </section>
        {error && <p role="alert">{error}</p>}
        {tab === "Overview" ? (
          <>
            <div className="grid">
              <article>
                <h2>
                  <Activity />
                  Validation accuracy <small>100 cases</small>
                </h2>
                <div className="metric">
                  {run.score}%{" "}
                  <span>
                    <ArrowUpRight />
                    {run.score - accuracy(38)} pts
                  </span>
                </div>
                {chart(run)}
                <footer>
                  <span>{count} cycles</span>
                  <span>Match threshold ≥ {run.threshold}</span>
                </footer>
              </article>
              <article className="wallet">
                <svg
                  viewBox="0 0 340 180"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {Array.from({ length: 24 }, (_, i) => (
                    <path
                      key={i}
                      d={
                        "M-20 " +
                        (80 + i * 4) +
                        " C130 " +
                        (230 - i * 7) +
                        " 185 " +
                        (-95 + i * 8) +
                        " 380 " +
                        (70 + i * 3)
                      }
                      stroke="#ac94ff"
                      strokeOpacity=".34"
                      fill="none"
                    />
                  ))}
                </svg>
                <h2>
                  <Wallet />
                  Available balance
                </h2>
                <div className="metric">{usd(policy.budget - run.spent)}</div>
                <div className="funds">
                  <footer>
                    <span>{usd(run.spent)} spent</span>
                    <span>{usd(policy.budget)} cap</span>
                  </footer>
                  <div className="meter">
                    <div
                      style={{ width: (100 * run.spent) / policy.budget + "%" }}
                    />
                  </div>
                  <footer>
                    Invoices paid · {paid.length}
                    <b>{usd(run.spent - fees)}</b>
                  </footer>
                  <footer>
                    Tool & compute fees<b>{usd(fees)}</b>
                  </footer>
                </div>
              </article>
            </div>
            <section className="notice">
              <ShieldCheck />
              <div>
                <b>Simulated payments only</b> · Each cycle buys a test,
                evaluates a threshold change and checks one invoice against your
                limits.
              </div>
            </section>
          </>
        ) : null}
        {tab === "Integrations" ? (
          <article>
            <p>
              Optional commands run separately from the simulation. See README
              for required keys and potential provider charges.
            </p>
            <DriftLab key={"drift" + revision} threshold={run.threshold} />
            <Brief key={"brief" + revision} run={run} />
            <ReviewLab key={"review" + revision} run={run} />
            <Challenge key={revision} run={run} />
            {adapters.map(([name, desc, cmd]) => (
              <div className="integration" key={name}>
                <b>{name}</b>
                <span>{desc}</span>
                <code>{cmd}</code>
              </div>
            ))}
          </article>
        ) : (
          <article className="ledger">
            <h2>
              <Layers />
              {tab === "Overview" ? "Recent decisions" : "All decisions"}
              {tab === "Overview" ? (
                <button onClick={() => setTab("Ledger")}>
                  View all <ChevronRight />
                </button>
              ) : (
                <>
                  <select
                    aria-label="Payment status"
                    value={filter}
                    onChange={(e) => select(e.target.value)}
                  >
                    {["All", "Paid", "Held"].map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                  <button onClick={exportRun}>
                    <Download />
                    Export run
                  </button>
                </>
              )}
            </h2>
            <div className="row labels">
              <span>Supplier</span>
              <span>Cycle</span>
              <span>Threshold</span>
              <span>Invoice</span>
              <span>Status</span>
            </div>
            {list.slice(0, tab === "Overview" ? 5 : 100).map((r) => (
              <button className="row" key={r.id} onClick={() => open(r)}>
                <b>
                  <i>{r.id % 2 ? <Boxes /> : <Cpu />}</i>
                  {r.vendor}
                </b>
                <span>#{String(r.id).padStart(3, "0")}</span>
                <span>
                  {r.previous} → {r.threshold}
                </span>
                <b>{usd(r.amount)}</b>
                <span className={r.paid ? "paid" : "held"}>
                  {r.paid ? "Paid" : "Held"}
                </span>
                <ChevronRight />
              </button>
            ))}
            {!list.length && (
              <p>No matching decisions. Run a cycle or change the filter.</p>
            )}
          </article>
        )}
        <p className="foot">
          Synthetic invoices ·{" "}
          {remote ? "Convex sync" : "Saved in this browser"} · No real funds
        </p>
      </main>
      {dialog && (
        <div className="shade" onClick={() => open(null)}>
          <article
            role="dialog"
            aria-modal="true"
            onClick={(e) => e.stopPropagation()}
          >
            <h2>
              {dialog === "policy"
                ? "New sandbox run"
                : dialog.vendor + " · Cycle " + dialog.id}
              <button aria-label="Close" onClick={() => open(null)}>
                <X />
              </button>
            </h2>
            {dialog === "policy" ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const budget = Math.round(Number(data.get("budget")) * 100),
                    limit = Math.round(Number(data.get("limit")) * 100);
                  if (limit > budget) {
                    warn("Cap exceeds budget.");
                    return;
                  }
                  void change({ budget, limit });
                }}
              >
                <p>
                  Starting a new run clears the current ledger and resets the
                  learned threshold to 38. Export your run first to keep it.
                </p>
                <label>
                  Budget ($)
                  <input
                    name="budget"
                    type="number"
                    step=".01"
                    min="1"
                    max="1000"
                    required
                    defaultValue={policy.budget / 100}
                  />
                </label>
                <label>
                  Per-payment cap ($)
                  <input
                    name="limit"
                    type="number"
                    step=".01"
                    min=".01"
                    max="1000"
                    required
                    defaultValue={policy.limit / 100}
                  />
                </label>
                {error && <p>{error}</p>}
                <button disabled={pending} className="primary">
                  Start new run
                </button>
              </form>
            ) : (
              <>
                <p>
                  {dialog.reason} · {dialog.paid ? "Paid" : "Held"}{" "}
                  {usd(dialog.amount)}
                </p>
                <footer>
                  Invoice match<b>{dialog.match} / 100</b>
                </footer>
                <footer>
                  Threshold
                  <b>
                    {dialog.previous} → {dialog.threshold}
                  </b>
                </footer>
                <footer>
                  Search step
                  <b>
                    {dialog.radius} → {dialog.nextRadius}
                  </b>
                </footer>
                <footer>
                  Validation accuracy<b>{dialog.score}%</b>
                </footer>
                <footer>
                  Test cost<b>{usd(dialog.fee)}</b>
                </footer>
                <footer>
                  Remaining balance<b>{usd(policy.budget - dialog.spent)}</b>
                </footer>
                <p>
                  {dialog.previous === dialog.threshold
                    ? "Kept the existing threshold because the candidate did not improve validation accuracy."
                    : "Promoted the new threshold after it improved validation accuracy."}
                </p>
              </>
            )}
          </article>
        </div>
      )}
    </>
  );
}
