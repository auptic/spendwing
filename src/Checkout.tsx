import { useContext } from "react";
import { Access } from "./access";
import { LocalVoice } from "./Brief";
import { action, observe } from "./monitor";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Bot,
  ReceiptText,
  Check,
  CreditCard,
  MapPin,
  X,
  BookOpen,
  Coffee,
  Box,
  ShieldCheck,
  ChevronRight,
} from "lucide-react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../convex/_generated/api";
import { sessionKey } from "./session";
import WalletSleeve from "./WalletSleeve";
import { Brand } from "./Brand";
import {
  apply,
  empty,
  products,
  addresses,
  methods,
  evaluate,
  money,
  isTool,
  type Change,
  type Wallet,
  type SKU,
} from "./wallet";

type Request = { id: string; sku: SKU };
type StoreProps = Request & { account: string; logout: () => void };
type State = Wallet & { revision: number };
const profiles = ["alex@example.test", "sam@example.test"];
const auth = "spendwing-demo-user";
const tools: SKU[] = ["compute", "search", "inference"];
const order = (sku: SKU) =>
  (location.hash = "checkout/" + sku + "/" + crypto.randomUUID());
const code = () =>
  String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
function remembered() {
  const value =
    sessionStorage.getItem(auth) || localStorage.getItem(auth) || "";
  return profiles.includes(value) ? value : "";
}
function accountKey(account: string) {
  if (account === profiles[0]) return sessionKey;
  const k = "spendwing-sample-key";
  const value = localStorage.getItem(k) || crypto.randomUUID();
  localStorage.setItem(k, value);
  return value;
}
export function Checkout(props: Request) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [account, select] = useState(remembered);
  const [email, pick] = useState(profiles[0]);
  const [remember, keep] = useState(true);
  const [pin, issue] = useState("");
  const [entered, type] = useState("");
  const [wrong, warn] = useState(false);
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    const refresh = () => select(remembered());
    window.addEventListener("storage", refresh);
    return () => {
      d.close();
      window.removeEventListener("storage", refresh);
    };
  }, []);
  function logout() {
    sessionStorage.removeItem(auth);
    localStorage.removeItem(auth);
    select("");
    issue("");
    type("");
    warn(false);
  }
  function challenge() {
    type("");
    warn(false);
    issue(code());
  }
  const close = () => (location.hash = "home");
  const cloud = useContext(Access);
  const product = products[props.sku];
  const isOrder = props.id !== "wallet" && props.id !== "agents";
  return (
    <dialog
      ref={dialog}
      className="sw wallet-view"
      aria-label="Spendwing sandbox"
      onCancel={close}
    >
      <div className="flex">
        <span className="brand">
          <Brand />
        </span>
        <button aria-label="Close" onClick={close}>
          <X size={20} />
        </button>
      </div>
      <div className="demo">Demo only · No real payments or messages</div>
      {cloud.signedIn ? (
        <Remote {...props} account="Spendwing" logout={cloud.logout!} />
      ) : (
        <>
          <div className={!account ? "wallet-spread" : undefined}>
            {!account && <WalletSleeve email={email} />}
            <div>
              {cloud.login && (
                <>
                  <button onClick={cloud.login}>
                    {import.meta.env.DEV &&
                    import.meta.env.VITE_WORKOS_CLIENT_ID
                      ? "Sign in to sync your wallet"
                      : "Sign in with GitHub"}
                  </button>
                  <p>Or use a separate sample wallet on this device.</p>
                </>
              )}
              {!account ? (
                !pin ? (
                  <>
                    <h2>
                      {isOrder ? "Pay with Spendwing" : "Open your wallet"}
                    </h2>
                    {isOrder && (
                      <div className="flex summary">
                        <div>
                          <b>{product.vendor}</b>
                          <p>{product.item}</p>
                        </div>
                        <b>{money(product.cents)}</b>
                      </div>
                    )}
                    <p>Choose a sample email to find or create a wallet.</p>
                    <label className="field">
                      Email
                      <select
                        value={email}
                        onChange={(e) => pick(e.target.value)}
                      >
                        {profiles.map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label className="remember">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => keep(e.target.checked)}
                      />
                      Remember me on this device
                    </label>
                    <button className="dark full" onClick={challenge}>
                      Continue <ArrowRight size={16} />
                    </button>
                  </>
                ) : (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (entered !== pin) {
                        warn(true);
                        return;
                      }
                      logout();
                      (remember ? localStorage : sessionStorage).setItem(
                        auth,
                        email,
                      );
                      select(email);
                    }}
                  >
                    <h2>Verify your email</h2>
                    <p>{email}</p>
                    <div className="flex summary">
                      <span>Simulated inbox</span>
                      <b className="code">{pin}</b>
                    </div>
                    <label className="field">
                      Enter the six-digit code
                      <input
                        inputMode="numeric"
                        placeholder="000000"
                        autoComplete="off"
                        value={entered}
                        maxLength={6}
                        onChange={(e) =>
                          type(e.target.value.replace(/\D/g, ""))
                        }
                      />
                    </label>
                    {wrong && (
                      <p role="alert">
                        Incorrect code. Use the latest demo code above.
                      </p>
                    )}
                    <button
                      className="dark full"
                      disabled={entered.length !== 6}
                    >
                      Verify
                    </button>
                    <div className="flex">
                      <button type="button" onClick={challenge}>
                        New code
                      </button>
                      <button type="button" onClick={() => issue("")}>
                        Change email
                      </button>
                    </div>
                  </form>
                )
              ) : (
                <Local {...props} account={account} logout={logout} />
              )}
            </div>
          </div>
        </>
      )}
    </dialog>
  );
}
function Remote(props: StoreProps) {
  const state = useQuery(api.myFunctions.wallet, {});
  const review = useMutation(api.myFunctions.review);
  return state ? (
    <Panel
      {...props}
      state={state}
      save={(change) => review({ revision: state.revision, change })}
    />
  ) : (
    <p>Connecting to Convex…</p>
  );
}
function Local(props: StoreProps) {
  const key = "spendwing:" + accountKey(props.account);
  function read(): State {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw) as State;
    const old =
      props.account === profiles[0]
        ? localStorage.getItem("iterant-demo-v1")
        : null;
    return { ...(old ? (JSON.parse(old) as Wallet) : empty), revision: 0 };
  }
  const [state, set] = useState(read);
  useEffect(() => {
    const update = () => set(read());
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  });
  async function save(change: Change) {
    return navigator.locks.request(key, () => {
      const current = read();
      if (state.revision !== current.revision) {
        set(current);
        return false;
      }
      const wallet = apply(current, change);
      if (wallet === current) return false;
      const next = { ...wallet, revision: current.revision + 1 };
      localStorage.setItem(key, JSON.stringify(next));
      set(next);
      return true;
    });
  }
  return <Panel {...props} state={state} save={save} />;
}

function Defaults({
  remaining,
  state,
  save,
  cancel,
}: {
  remaining: number;
  state: State;
  save: (c: Change) => Promise<boolean>;
  cancel: () => void;
}) {
  const [cards, setCards] = useState(state.cards ?? [0]);
  const [places, setPlaces] = useState(state.places ?? [0]);
  function field(
    title: string,
    labels: string[],
    list: number[],
    set: (values: number[]) => void,
  ) {
    return (
      <div className="settings">
        <b>{title}</b>
        {labels.map((label, i) => (
          <div className="flex line" key={label}>
            <span>{label}</span>
            {list[0] === i ? (
              <span className="default">
                <Check size={14} /> Default
              </span>
            ) : list.includes(i) ? (
              <div>
                <button
                  onClick={() => set([i, ...list.filter((x) => x !== i)])}
                >
                  Use
                </button>
                <button
                  aria-label={"Remove " + label}
                  onClick={() => set(list.filter((x) => x !== i))}
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <button
                aria-label={"Add " + label}
                onClick={() => set([i, ...list])}
              >
                + Add
              </button>
            )}
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="wallet-spread">
      <WalletSleeve
        key={cards[0]}
        wallet={state}
        method={cards[0]}
        remaining={remaining}
      />
      <div>
        <h2>{state.cards ? "Wallet details" : "Set up your wallet"}</h2>
        <p>
          Choose sample details to save for future checkouts. Adding an option
          sets it as the default.
        </p>
        {field("Payment methods", methods, cards, setCards)}
        {field("Shipping addresses", addresses, places, setPlaces)}
        {state.grant && cards[0] !== state.cards?.[0] && (
          <p>Changing cards cancels your active agent budget.</p>
        )}
        <button
          className="dark full"
          onClick={() => void save({ cards, places })}
        >
          Save and continue
        </button>
        {state.cards && (
          <button className="full" onClick={cancel}>
            Cancel
          </button>
        )}
      </div>
    </div>
  );
}
function Panel({
  id,
  sku,
  account,
  logout,
  state: w,
  save,
}: StoreProps & { state: State; save: (change: Change) => Promise<boolean> }) {
  const cloud = useContext(Access);
  const [editing, edit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, show] = useState("");
  const [tool, choose] = useState<SKU>("compute");
  const [budget, setBudget] = useState(2400);
  const { remaining, blocked, previous } = evaluate(w, sku, id);
  const p = products[sku];
  const grant = w.grant;
  const agent = isTool(sku);
  const Glyph = agent ? Box : sku === "coffee" ? Coffee : BookOpen;
  async function commit(c: Change) {
    if (busy) return false;
    setBusy(true);
    show("");
    try {
      if (await observe(action(c), cloud.signedIn, () => save(c))) {
        edit(false);
        return true;
      }
      show(
        "Wallet changed or request blocked. Review your current limits and try again.",
      );
    } catch {
      show("Could not save this change. Check your connection and storage.");
    } finally {
      setBusy(false);
    }
    return false;
  }
  const receipt = (d: Wallet["history"][number]) => (
    <div className="receipt">
      <div className="flex">
        <b>{products[d.sku].vendor}</b>
        <b>{money(products[d.sku].cents)}</b>
      </div>
      <p>
        {products[d.sku].item} · {d.approved ? "Paid in demo" : "Declined"}
      </p>
      {d.approved && (
        <p>
          {methods[d.method ?? 0]}
          {d.virtual && " · Virtual •••• " + d.virtual}
          {d.automatic && " · Agent budget"}
        </p>
      )}
      <LocalVoice
        text={
          products[d.sku].item +
          ". " +
          money(products[d.sku].cents) +
          ". " +
          (d.approved ? "Paid in the simulation." : "Request declined.") +
          " No real funds moved."
        }
      />
      {d.address !== undefined && <p>{addresses[d.address]}</p>}
      <small>
        {d.at ? new Date(d.at).toLocaleString() + " · " : ""}#{d.id.slice(0, 8)}
      </small>
    </div>
  );
  const history = (
    <details open={id === "wallet"}>
      <summary>Activity ({w.history.length})</summary>
      {w.history.length === 0 ? (
        <p>Purchases and declined requests will appear here.</p>
      ) : (
        w.history
          .slice()
          .reverse()
          .map((d) => <div key={d.id}>{receipt(d)}</div>)
      )}
    </details>
  );
  const items = (choices: SKU[]) =>
    choices.map((s) => (
      <button className="store" key={s} onClick={() => order(s)}>
        <span>
          {products[s].vendor} · {money(products[s].cents)}
        </span>
        <ChevronRight size={16} />
      </button>
    ));
  const details = w.cards && w.places && (
    <div className="details">
      <div className="flex">
        <CreditCard size={18} />
        <span>{methods[w.cards[0]]}</span>
        <button onClick={() => edit(true)}>Change</button>
      </div>
      {(!agent || id === "wallet") && (
        <div className="flex">
          <MapPin size={18} />
          <span>{addresses[w.places[0]]}</span>
        </div>
      )}
    </div>
  );
  const policy = (
    <label className="flex line">
      Per agent purchase
      <select
        aria-label="Per agent purchase"
        value={w.limit}
        onChange={(e) => void commit({ limit: Number(e.target.value) })}
      >
        {[1000, 2500, 5000].map((n) => (
          <option key={n} value={n}>
            {money(n)}
          </option>
        ))}
      </select>
    </label>
  );
  const jobs = grant
    ? Math.floor(Math.min(grant.left, remaining) / products[grant.sku].cents)
    : 0;
  const price = products[tool].cents;
  const issue =
    price > w.limit
      ? "This item exceeds your per-purchase limit."
      : budget < price
        ? "Choose a budget that covers at least one task."
        : budget > remaining
          ? "This budget exceeds your available balance."
          : "";
  const capacity = Math.floor(budget / price);
  const [single, setSingle] = useState(false);
  const isAgents = id === "agents";
  const isOrder = id !== "wallet" && !isAgents;
  const approved = previous?.approved && previous.sku === sku;
  return (
    <>
      <fieldset disabled={busy}>
        {!w.cards || editing ? (
          <Defaults
            remaining={remaining}
            state={w}
            save={commit}
            cancel={() => edit(false)}
          />
        ) : (
          <div
            className={
              id === "wallet" ? "wallet-spread" : "wallet-spread pay-spread"
            }
          >
            <WalletSleeve
              wallet={w}
              method={w.cards[0]}
              remaining={remaining}
            />
            <div className="payment-content">
              {id !== "wallet" && (
                <a
                  className="pay-back"
                  href={isOrder && agent ? "#agents" : "#wallet"}
                >
                  <ArrowLeft size={15} />
                  {isOrder && agent ? "Agent payments" : "Wallet"}
                </a>
              )}
              {id === "wallet" ? (
                <>
                  <h2>Your wallet</h2>
                  <p>{money(10000 - remaining)} spent of $100.00</p>
                  <meter
                    aria-label="Demo balance spent"
                    max={10000}
                    value={10000 - remaining}
                  />
                  {details}
                  <button
                    className="dark full"
                    onClick={() => (location.hash = "agents")}
                  >
                    Agent payments <ArrowRight size={16} />
                  </button>
                  <h3>Shop sample stores</h3>
                  {items(["notebook", "coffee"])}
                  {history}
                </>
              ) : isAgents ? (
                <>
                  <h2>Agent payments</h2>
                  <div
                    className="pay-modes"
                    role="group"
                    aria-label="Approval type"
                  >
                    <button
                      aria-pressed={!single}
                      onClick={() => setSingle(false)}
                    >
                      <Bot />
                      Agent budget
                    </button>
                    <button
                      aria-pressed={single}
                      onClick={() => setSingle(true)}
                    >
                      <ReceiptText />
                      One-time
                    </button>
                  </div>
                  {policy}
                  {grant && (
                    <p>
                      Changing the limit or default card cancels your active
                      budget.
                    </p>
                  )}
                  <div
                    key={single ? "once" : grant ? "running" : "setup"}
                    className="pay-step"
                  >
                    {single ? (
                      <>
                        <h3>Review one request</h3>
                        <p>
                          Approve or decline an individual purchase. It won’t
                          use your agent budget.
                        </p>
                        {items(tools)}
                      </>
                    ) : grant ? (
                      <div className="receipt">
                        <b
                          className="grant-value"
                          key={grant.left}
                          role="status"
                        >
                          {products[grant.sku].vendor} · {money(grant.left)}{" "}
                          left
                        </b>
                        <p>
                          Each demo task buys one{" "}
                          {products[grant.sku].item.toLowerCase()} order for{" "}
                          {money(products[grant.sku].cents)}.
                        </p>
                        <button
                          className="dark full"
                          disabled={
                            Math.min(grant.left, remaining) <
                            products[grant.sku].cents
                          }
                          onClick={() =>
                            void commit({
                              id: crypto.randomUUID(),
                              sku: grant.sku,
                              automatic: true,
                              approved: true,
                            })
                          }
                        >
                          Run agent task
                        </button>
                        {jobs > 1 && (
                          <button
                            className="full"
                            onClick={() =>
                              void commit({
                                sku: grant.sku,
                                tasks: Array.from({ length: jobs }, () =>
                                  crypto.randomUUID(),
                                ),
                              })
                            }
                          >
                            Run {jobs} tasks for{" "}
                            {money(jobs * products[grant.sku].cents)}
                          </button>
                        )}
                        {!jobs && (
                          <p role="status">
                            Stopped. The remaining budget or wallet balance
                            cannot cover another task.
                          </p>
                        )}
                        <button
                          className="full"
                          onClick={() => void commit({ grant: null })}
                        >
                          Cancel budget
                        </button>
                      </div>
                    ) : (
                      <>
                        <label className="field">
                          Merchant for repeat purchases
                          <select
                            value={tool}
                            onChange={(e) => choose(e.target.value as SKU)}
                          >
                            {tools.map((s) => (
                              <option key={s} value={s}>
                                {products[s].vendor} ·{" "}
                                {money(products[s].cents)} each
                              </option>
                            ))}
                          </select>
                        </label>
                        <div
                          className="budget-options"
                          role="group"
                          aria-label="Total budget"
                        >
                          <span>Total budget</span>
                          {[800, 1200, 2400, 3600, 4800, 7200].map((n) => (
                            <button
                              key={n}
                              type="button"
                              aria-pressed={budget === n}
                              onClick={() => setBudget(n)}
                            >
                              ${n / 100}
                            </button>
                          ))}
                        </div>
                        <div className="budget-preview" role="status">
                          <ShieldCheck size={18} />
                          <span key={issue + tool + budget}>
                            {issue ||
                              `Up to ${capacity} ${capacity === 1 ? "task" : "tasks"} at ${money(price)} each`}
                          </span>
                        </div>
                        <button
                          className="dark full"
                          disabled={!!issue}
                          onClick={() =>
                            void commit({ grant: { sku: tool, left: budget } })
                          }
                        >
                          Approve {money(budget)} budget
                        </button>
                      </>
                    )}
                  </div>
                  {history}
                </>
              ) : previous ? (
                <div className="pay-step" role="status">
                  <span className={"pay-seal" + (approved ? " paid" : "")}>
                    {approved ? <Check /> : <X />}
                  </span>
                  <h2>
                    {previous.sku !== sku
                      ? "Request already used"
                      : previous.approved
                        ? "Payment successful"
                        : "Request declined"}
                  </h2>
                  <p>Simulation only. No money moved.</p>
                  {receipt(previous)}
                  <button
                    className="dark full"
                    onClick={() =>
                      agent
                        ? (location.hash = "agents")
                        : order(sku === "coffee" ? "notebook" : "coffee")
                    }
                  >
                    {agent ? "Agent payments" : "Try another store"}
                    <ArrowRight size={16} />
                  </button>
                </div>
              ) : (
                <div className="pay-step">
                  <h2>{agent ? "Review request" : "Review checkout"}</h2>
                  <div className="product">
                    <Glyph size={24} />
                    <div>
                      <b>{p.vendor}</b>
                      <p>{p.item}</p>
                    </div>
                  </div>
                  <div className="amount">{money(p.cents)}</div>
                  <p>
                    {agent
                      ? "Agent request · One-time approval"
                      : "Free shipping · Tax included"}{" "}
                    · USD
                  </p>
                  {details}
                  {agent && (
                    <p>
                      Agent limit {money(w.limit)} per purchase. A unique demo
                      card reference will appear on your receipt.
                    </p>
                  )}
                  {blocked && (
                    <div className="reason">
                      <ShieldCheck size={18} />
                      {blocked}
                    </div>
                  )}
                  <button
                    className="dark full"
                    disabled={!!blocked}
                    onClick={() => void commit({ sku, id, approved: true })}
                  >
                    {agent ? "Approve" : "Pay"} {money(p.cents)}
                  </button>
                  {agent && (
                    <button
                      className="full"
                      onClick={() => void commit({ sku, id, approved: false })}
                    >
                      Decline request
                    </button>
                  )}
                  {!blocked && (
                    <small className="after-payment">
                      Balance after approval · {money(remaining - p.cents)}
                    </small>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="flex account">
        {isOrder && agent && <a href="#wallet">Wallet</a>}
        <button onClick={logout}>Sign out · {account}</button>
      </div>
    </>
  );
}
