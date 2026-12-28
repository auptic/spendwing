import { lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { money } from "./wallet";
const Markdown = lazy(() => import("react-markdown"));
type Review = {
  status: "review";
  summary: string;
  methods: string[];
  notices: string[];
  total: number;
  shop: string;
  checkoutId: string;
  approval: string;
};
type Result =
  | Review
  | { status: "merchant"; url: string }
  | { status: "unconfirmed"; url?: string }
  | { status: "completed"; orderId: string; total?: number; messages: string[] }
  | { status: "over_budget"; total: number }
  | { status: "error" | "practice_done" | "blocked" };
type Props = {
  offer: { category: string; cents: number; merchant: string };
  limit: number;
  busy: boolean;
  wait: (v: boolean) => void;
  children: ReactNode;
};
const path = "/oauth/shop/";
export function ShopPayment({ offer, limit, busy, wait, children }: Props) {
  const [session, setSession] = useState<{
    enabled: boolean;
    connected: boolean;
    delegated?: boolean;
  }>({ enabled: false, connected: false });
  const [ticket, setTicket] = useState<string>();
  const [result, show] = useState<Result>();
  const [method, choose] = useState<number>();
  const [practice, simulate] = useState(false);
  useEffect(() => {
    if (window.top !== window || offer.category !== "catalog") return;
    let active = true;
    const refresh = () => {
      void fetch(path + "status", { cache: "no-store" })
        .then(async (r) => {
          const state = (await r.json()) as typeof session;
          if (active && r.ok) setSession(state);
        })
        .catch(() => undefined);
    };
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, [offer.category]);
  useEffect(() => {
    if (!session.delegated || !session.connected || result || practice) return;
    let active = true;
    void fetch(path + "delegate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...offer, limit }),
    })
      .then(async (r) => {
        if (!r.ok) return;
        const data = await r.json();
        if (active && typeof data.ticket === "string") setTicket(data.ticket);
      })
      .catch(() => undefined);
    const timer = window.setTimeout(() => {
      active = false;
      setTicket(undefined);
    }, 295000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [session.delegated, session.connected, offer, limit, result, practice]);
  async function send(action: "prepare" | "approve" | "disconnect" | "buy") {
    if (busy) return;
    wait(true);
    try {
      const body =
        action === "buy"
          ? { ticket }
          : action === "prepare"
            ? { ...offer, limit }
            : action === "approve" && result?.status === "review"
              ? {
                  shop: result.shop,
                  checkoutId: result.checkoutId,
                  approval: result.approval,
                  method,
                  total: result.total,
                }
              : {};
      const r = await fetch(path + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!r.ok) throw Error();
      if (action === "disconnect") {
        setSession({ enabled: true, connected: false });
        show(undefined);
        return;
      }
      show((await r.json()) as Result);
    } catch {
      show({
        status:
          action === "approve" || action === "buy" ? "unconfirmed" : "error",
      });
    } finally {
      wait(false);
    }
  }
  if (!result && !practice)
    return (
      <>
        {session.enabled &&
          (session.connected ? (
            <>
              {ticket && session.delegated && (
                <>
                  <p>
                    Use your existing Shop permission and saved delivery
                    details. This places one order immediately if shipping and
                    tax fit your budget.
                  </p>
                  <button
                    disabled={busy}
                    className="dark full"
                    onClick={() => void send("buy")}
                  >
                    Buy for me · up to {money(limit)}
                  </button>
                </>
              )}
              <p>
                Shop connected. Share your saved checkout details with{" "}
                {offer.merchant} to review the final price.
              </p>
              <button
                disabled={busy}
                className="dark full"
                onClick={() => void send("prepare")}
              >
                Review with Shop Pay
              </button>
              <button
                disabled={busy}
                className="full"
                onClick={() => void send("disconnect")}
              >
                Disconnect Shop
              </button>
            </>
          ) : (
            <form
              className="shop-connect"
              action={path + "start"}
              method="post"
              target="_blank"
              rel="noopener"
            >
              <button disabled={busy} className="dark full">
                Connect Shop in a new tab
              </button>
            </form>
          ))}
        {children}
        <button
          className="full trial"
          disabled={busy}
          onClick={() => {
            simulate(true);
            choose(undefined);
          }}
        >
          Try approval without paying
        </button>
      </>
    );
  if (result?.status === "practice_done")
    return (
      <section className="pay-review">
        <b>Practice complete</b>
        <p>
          Spendwing simulated a purchase from {offer.merchant} for{" "}
          {money(offer.cents)}. No order was placed or payment taken.
        </p>
      </section>
    );
  if (result?.status === "completed")
    return (
      <section className="pay-review">
        <b>Order confirmed</b>
        <p>
          {offer.merchant} · {money(result.total ?? offer.cents)}
          {result.total ? " total" : " item price"}
        </p>
        <p>Order {result.orderId}</p>
        {result.messages.map((m, i) => (
          <p key={i}>{m}</p>
        ))}
      </section>
    );
  if (result?.status === "unconfirmed")
    return (
      <>
        <b>Payment unconfirmed</b>
        <p>
          Check Shop and your email before buying again. Spendwing won’t retry.
        </p>
        {result.url && (
          <a href={result.url} rel="noreferrer">
            Check with the merchant
          </a>
        )}
      </>
    );
  if (result?.status === "merchant")
    return (
      <>
        <p>This store requires checkout on its own site.</p>
        <a className="full dark" href={result.url} rel="noreferrer">
          Continue to {offer.merchant}
        </a>
      </>
    );
  if (result?.status === "over_budget")
    return (
      <p>{money(result.total)} exceeds your budget. No payment submitted.</p>
    );
  if (result?.status === "blocked")
    return (
      <p role="alert">
        I couldn’t verify this purchase under your Shop permission. No payment
        submitted. Check the listing and your spending limits.
      </p>
    );
  if (result?.status === "error")
    return (
      <p>
        Unable to verify checkout. No payment submitted. Refresh your selection.
      </p>
    );
  const review = result?.status === "review" ? result : undefined;
  if (!practice && !review) return null;
  const total = review?.total ?? offer.cents;
  return (
    <Suspense fallback={<p>Loading summary…</p>}>
      <section className="pay-review">
        <b>
          {practice
            ? "Practice approval · No charge"
            : "Shop Pay · Final review"}
        </b>
        {practice ? (
          <p>
            Sample total {money(total)} USD with $0 shipping and tax. This
            simulation uses a fictional card and sends no order.
          </p>
        ) : (
          <>
            <Markdown
              skipHtml
              disallowedElements={["img", "a"]}
              unwrapDisallowed
            >
              {review?.summary}
            </Markdown>
            {review?.notices.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </>
        )}
        <fieldset disabled={busy}>
          <legend>Choose a payment method</legend>
          {(review?.methods ?? ["Practice card •••• 4242"]).map((label, i) => (
            <label key={i}>
              <input
                type="radio"
                name="payment"
                checked={method === i}
                onChange={() => choose(i)}
              />
              {label}
            </label>
          ))}
        </fieldset>
        <button
          className="dark full"
          disabled={busy || method === undefined || total > limit}
          onClick={() =>
            practice ? show({ status: "practice_done" }) : void send("approve")
          }
        >
          {busy
            ? "Checking payment…"
            : practice
              ? "Approve practice purchase"
              : "Approve and pay " + money(total) + " USD"}
        </button>
        <button
          disabled={busy}
          className="full"
          onClick={() => {
            simulate(false);
            show(undefined);
            choose(undefined);
          }}
        >
          Cancel
        </button>
      </section>
    </Suspense>
  );
}
