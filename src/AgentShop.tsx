import { useEffect, useState } from "react";
import { money } from "./wallet";
type State = {
  available?: boolean;
  connected?: boolean;
  checkoutEnabled?: boolean;
  delegatedEnabled?: boolean;
  delegated?: boolean;
  blocked?: "quote" | "policy";
  revocationPending?: boolean;
  until?: number;
  offers?: {
    key: string;
    name: string;
    merchant: string;
    cents: number;
    limit: number;
  }[];
  checkout?: string;
  phase?: string;
  name?: string;
  merchant?: string;
  amount?: number;
  limit?: number;
  shipping?: { id: string; title: string; selected: boolean; cents?: number }[];
  approval?: string;
  revision?: string;
};
async function request(practice: boolean, data: object): Promise<State> {
  const response = await fetch(
    "/oauth/link/" + (practice ? "practice" : "wallet"),
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    },
  );
  if (!response.ok) throw Error();
  return response.json();
}
export function AgentShop({ practice }: { practice: boolean }) {
  const [s, set] = useState<State>({}),
    [budget, limit] = useState("100"),
    [query, choose] = useState("headphones"),
    [busy, wait] = useState(true),
    [error, warn] = useState("");
  useEffect(() => {
    let active = true;
    request(practice, { op: "status" })
      .then((r) => {
        if (active) set(r);
      })
      .catch(() => {
        if (active) warn("Couldn’t load your order. Try again.");
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [practice]);
  useEffect(() => {
    if (!s.connected || !s.until) return;
    const expiry = s.until;
    const expire = () => {
      if (Date.now() >= expiry) set({ available: true, connected: false });
    };
    const timer = window.setTimeout(
      expire,
      Math.max(0, expiry - Date.now()) + 10,
    );
    window.addEventListener("pageshow", expire);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", expire);
    };
  }, [s.connected, s.until]);
  async function run(op: string, params: object = {}) {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const next = await request(practice, {
        op,
        checkout: s.checkout,
        revision: s.revision,
        ...params,
      });
      set(next);
      if (op === "finish" && next.phase === "pending")
        warn("Still waiting for payment approval.");
    } catch {
      warn(
        op === "disconnect"
          ? "Couldn’t confirm disconnection. Check wallet status or remove Spendwing in Link."
          : "Couldn’t confirm this step. Check order status before trying again.",
      );
    } finally {
      wait(false);
    }
  }
  const phase = s.phase;
  return (
    <>
      <h2>
        {phase === "completed"
          ? "Order receipt"
          : phase === "pending"
            ? "Payment approval"
            : phase
              ? "Review order"
              : "Shop with Spendwing"}
      </h2>
      <p className="demo">
        {practice
          ? "Practice order · Fictional stores and funds. Nothing ships."
          : s.connected
            ? "Link wallet connected · This browser only"
            : "Link Agent Wallet"}
      </p>
      <fieldset disabled={busy}>
        {!practice && !s.connected ? (
          !busy &&
          s.available !== undefined && (
            <>
              {s.revocationPending && (
                <p role="alert">
                  Disconnected here. Stripe hasn’t confirmed revocation yet.
                  Remove Spendwing in Link to end access immediately.
                </p>
              )}
              {location.hash.endsWith("?link=cancelled") && (
                <p role="status">Connection cancelled. No purchase was made.</p>
              )}
              {location.hash.endsWith("?link=failed") && (
                <p role="alert">
                  This Link connection failed or expired. Please start again.
                </p>
              )}
              {s.available ? (
                <form method="post" action="/oauth/link/connect">
                  <p>
                    Sign in with Link to connect for one hour on this browser.
                    Connecting won’t charge you. You choose whether to delegate
                    a single purchase or review it first.
                  </p>
                  <button className="dark full">Connect Link wallet</button>
                </form>
              ) : (
                <p>
                  Wallet connections aren’t available yet. You can still compare
                  real stores or try a practice order.
                </p>
              )}
              <a className="under" href="#order">
                Try a practice order
              </a>
            </>
          )
        ) : !practice && !s.checkoutEnabled ? (
          <p role="status">
            Your wallet is connected. In-app checkout is unavailable. You can
            still compare prices and check out directly with a store.
          </p>
        ) : !phase ? (
          <>
            <p>Set a one-order limit including shipping and tax.</p>
            <div className="shop-fields">
              <label>
                Find
                <select
                  value={query}
                  onChange={(e) => {
                    choose(e.target.value);
                    set({ ...s, offers: undefined });
                  }}
                >
                  <option value="headphones">Headphones</option>
                  <option value="earbuds">Earbuds</option>
                </select>
              </label>
              <label>
                Budget (USD)
                <input
                  inputMode="decimal"
                  value={budget}
                  onChange={(e) => {
                    limit(e.target.value);
                    set({ ...s, offers: undefined });
                  }}
                />
              </label>
            </div>
            <button
              className="dark full"
              onClick={() => void run("search", { query, budget })}
            >
              Compare offers
            </button>
            {s.offers?.length === 0 && (
              <p>No matches within budget. Nothing spent.</p>
            )}
            {!!s.offers?.length && (
              <p>
                {practice
                  ? "Choose a store to see shipping and tax."
                  : "Selecting a seller shares your saved Link contact and shipping details with that seller."}
              </p>
            )}
            {s.delegatedEnabled && !!s.offers?.length && (
              <p>
                {practice
                  ? "Practice with a $100 sample balance."
                  : "Use your Link balance and existing spending policy."}{" "}
                Buy for me orders one item immediately with default shipping to
                your saved address. Your cap includes tax and shipping.
              </p>
            )}
            {s.offers?.map((x) => (
              <div key={x.key}>
                <button
                  className="quote"
                  onClick={() => void run("prepare", { key: x.key })}
                >
                  <span>
                    {x.merchant}
                    <p>{x.name}</p>
                  </span>
                  <span>
                    {money(x.cents)}
                    <p>Review →</p>
                  </span>
                </button>
                {s.delegatedEnabled && (
                  <button
                    className="dark full"
                    onClick={() =>
                      void run("buy", { key: x.key, limit: x.limit })
                    }
                  >
                    {practice ? "Practice · " : ""}Buy for me at {x.merchant} ·
                    up to {money(x.limit)}
                  </button>
                )}
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="receipt">
              <b>{s.merchant}</b>
              <p>1 × {s.name}</p>
              <p>Limit {money(s.limit!)}</p>
              {s.blocked ? (
                <p role="alert">
                  {s.blocked === "policy"
                    ? "Your balance or spending policy doesn’t cover this order. Nothing purchased."
                    : "The offer changed, delivery is incomplete or the total exceeds your cap. Nothing purchased."}
                </p>
              ) : s.amount ? (
                <>
                  <h3>{money(s.amount)} total</h3>
                  <p>
                    Includes tax and shipping · {money(s.limit! - s.amount)}{" "}
                    under budget
                  </p>
                </>
              ) : (
                <p role="alert">
                  Over budget or incomplete. Choose another delivery option or
                  start over.
                </p>
              )}
              {s.delegated && phase === "completed" && (
                <p>
                  Ordered by Spendwing under your{" "}
                  {practice ? "practice" : "Link"} policy ·{" "}
                  {s.shipping?.find((x) => x.selected)?.title}
                </p>
              )}
              {phase === "completed" && (
                <small style={{ overflowWrap: "anywhere" }}>
                  Order {s.checkout}
                </small>
              )}
            </div>
            {phase === "draft" && !s.blocked && !s.delegated && (
              <>
                {s.shipping?.map((x) => (
                  <button
                    key={x.id}
                    className={"quote" + (x.selected ? " winner" : "")}
                    aria-pressed={x.selected}
                    onClick={() => void run("ship", { option: x.id })}
                  >
                    <span>{x.title}</span>
                    <span>
                      {x.selected ? "✓ " : ""}
                      {x.cents != null ? money(x.cents) : "Select"}
                    </span>
                  </button>
                ))}
                {s.amount && (
                  <button
                    className="dark full"
                    onClick={() => void run("authorize")}
                  >
                    Request approval for {money(s.amount)}
                  </button>
                )}
              </>
            )}
            {phase === "pending" && (
              <>
                {s.approval && (
                  <a
                    href={s.approval}
                    target="_blank"
                    rel="noreferrer"
                    className="under"
                  >
                    Review in Link ↗
                  </a>
                )}
                <button
                  className="dark full"
                  onClick={() => void run("finish", { decision: "approve" })}
                >
                  {s.delegated
                    ? "Check authorization and finish"
                    : practice
                      ? "Approve practice order"
                      : "Place order after approval"}
                </button>
                {practice && (
                  <button
                    className="full"
                    onClick={() => void run("finish", { decision: "deny" })}
                  >
                    Decline
                  </button>
                )}
              </>
            )}
            {phase === "not_approved" && (
              <p>
                Link didn’t confirm policy approval. No order submitted. Check
                your wallet before starting over.
              </p>
            )}
            {phase === "denied" && <p>Declined. Nothing spent.</p>}
            {["requesting", "submitting"].includes(phase) && (
              <p>
                Waiting for confirmation. Check status and reconcile with the
                seller before ordering again.
              </p>
            )}
            {(practice ||
              ["draft", "completed", "denied", "not_approved"].includes(
                phase,
              )) && (
              <button className="full" onClick={() => void run("reset")}>
                Start over
              </button>
            )}
          </>
        )}
        {s.connected && s.until && (
          <p>
            Session ends at{" "}
            {new Date(s.until).toLocaleTimeString([], {
              hour: "numeric",
              minute: "2-digit",
            })}
            .
          </p>
        )}
        {s.connected && (
          <button className="full" onClick={() => void run("disconnect")}>
            Disconnect wallet
          </button>
        )}
        {error && <p role="alert">{error}</p>}
        {(error || phase === "submitting" || phase === "requesting") && (
          <button className="full" onClick={() => void run("status")}>
            Check order status
          </button>
        )}
      </fieldset>
      {busy && <p role="status">Checking…</p>}
      <p className="agent-option">
        <a href="#shop">Shop live with Shopify</a>
        {practice && (
          <>
            {" "}
            · <a href="#purchase">Link wallet access</a>
          </>
        )}
      </p>
    </>
  );
}
