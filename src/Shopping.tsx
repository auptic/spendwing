import { AgentShop } from "./AgentShop";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, X } from "lucide-react";
import { Brand } from "./Brand";
import { money } from "./wallet";
import {
  amount,
  compare,
  loadOffers,
  matches,
  type Feed,
  type Offer,
} from "./offers";
import "./shopping.css";

const key = "spendwing:flight-demo:v1";
type Receipt = {
  id: string;
  merchant: string;
  cents: number;
  arrival: string;
  limit: number;
  at: number;
};
function read(): Receipt | null {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) : null;
}
function Budget({
  value,
  onChange,
  live = false,
}: {
  value: string;
  onChange: (v: string) => void;
  live?: boolean;
}) {
  return (
    <label>
      {live ? "Budget (USD)" : "Trip budget (USD)"}
      <input
        type="text"
        inputMode="decimal"
        maxLength={8}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </label>
  );
}
function Trip() {
  const [budget, set] = useState("100");
  const [tonight, deadline] = useState(true);
  const [receipt, save] = useState(read);
  const [error, warn] = useState("");
  const [busy, wait] = useState(false);
  useEffect(() => {
    const update = () => save(read());
    window.addEventListener("storage", update);
    return () => window.removeEventListener("storage", update);
  }, []);
  const limit = amount(budget);
  const offers = compare(limit, tonight);
  const best = offers[0];
  async function commit() {
    if (busy || (!receipt && (!limit || limit > 10000 || best.reason))) return;
    wait(true);
    warn("");
    try {
      await navigator.locks.request(key, () => {
        const prior = read();
        if (prior?.id !== receipt?.id) {
          save(prior);
          return;
        }
        if (receipt) {
          localStorage.removeItem(key);
          save(null);
          return;
        }
        const next = {
          id: crypto.randomUUID(),
          merchant: best.merchant,
          arrival: best.arrival,
          cents: best.cents,
          limit,
          at: Date.now(),
        };
        localStorage.setItem(key, JSON.stringify(next));
        save(next);
      });
    } catch {
      warn(
        "Could not update this browser’s trip wallet. Enable site storage and try again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <p className="demo">
        Simulation only · Separate $100 trip wallet on this device
      </p>
      {receipt ? (
        <>
          <h2>Demo receipt</h2>
          <div className="receipt">
            <b>
              {receipt.merchant} · {money(receipt.cents)}
            </b>
            <p>Noise-canceling headphones · {receipt.arrival}</p>
            <p>{money(receipt.limit - receipt.cents)} left in your budget</p>
            <p>{money(10000 - receipt.cents)} left in your trip wallet</p>
            <small>
              #{receipt.id.slice(0, 8)} ·{" "}
              {new Date(receipt.at).toLocaleString()}
            </small>
          </div>
          <p>No money moved and no shipment was created.</p>
          <button
            className="full"
            disabled={busy}
            onClick={() => void commit()}
          >
            Reset trip wallet and clear receipt
          </button>
        </>
      ) : (
        <>
          <h2>Before the flight</h2>
          <p>
            It’s Wednesday. Find noise-canceling headphones before Thursday’s
            flight, or change the deadline to save money.
          </p>
          <div className="shop-fields">
            <Budget value={budget} onChange={set} />
            <label>
              Delivery
              <select
                value={tonight ? "today" : "any"}
                onChange={(e) => deadline(e.target.value === "today")}
              >
                <option value="today">By 6 PM today</option>
                <option value="any">Any day</option>
              </select>
            </label>
          </div>
          {!limit || limit > 10000 ? (
            <p role="alert">Enter $0.01 to $100.00.</p>
          ) : (
            <>
              {offers.map((o, i) => (
                <div
                  key={o.merchant}
                  className={"quote " + (!i && !o.reason ? "winner" : "")}
                >
                  <div>
                    <b>{o.merchant}</b>
                    <p>{o.arrival}</p>
                  </div>
                  <div>
                    {money(o.cents)}
                    <p>{o.reason || (!i ? "Best match" : "Eligible")}</p>
                  </div>
                </div>
              ))}
              {best.reason ? (
                <p role="status">
                  No offer meets both conditions. Nothing spent.
                </p>
              ) : (
                <button
                  className="dark full"
                  disabled={busy}
                  onClick={() => void commit()}
                >
                  Approve {money(best.cents)} demo purchase
                </button>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function Live() {
  const [params] = useState(
    () => new URLSearchParams(location.hash.split("?")[1]),
  );
  const start = params.get("limit") || "100";
  const [quote, show] = useState<{
    total: number;
    tax: number | null;
    shipping: number | null;
    url?: string;
    over: boolean;
  }>();
  const [region, state] = useState(""),
    [zip, postal] = useState("");
  const hosted =
    location.hostname === "spendwing.joshwilliams-research.workers.dev";
  const requested = params.get("variant");
  const [claim, claimCart] = useState(params.get("cart"));
  const [budget, set] = useState(amount(start) ? start : "100");
  const [category, choose] = useState(
    params.get("category") === "earbuds" ? "earbuds" : "headphones",
  );
  const [feed, update] = useState<Feed>();
  const [error, warn] = useState("");
  const [busy, wait] = useState(!!requested);
  const [selected, pick] = useState<Offer>();
  const limit = amount(budget);
  const lock = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!requested) return;
    let active = true;
    const initialLimit = amount(start);
    loadOffers(true)
      .then((data) => {
        if (!active) return;
        update(data);
        const found = matches(
          data,
          params.get("category") === "earbuds" ? "earbuds" : "headphones",
          initialLimit,
        ).find(
          (o) =>
            o.id === requested &&
            (!params.get("merchant") || params.get("merchant") === o.merchant),
        );
        if (found && found.cents === Number(params.get("price"))) pick(found);
        else warn("Offer unavailable or changed. Compare the latest prices.");
      })
      .catch(() => {
        if (active) warn("Could not verify this offer.");
      })
      .finally(() => {
        if (active) wait(false);
      });
    return () => {
      active = false;
    };
  }, [requested, start, params]);
  async function search(item?: Offer) {
    if (lock.current || !limit) return;
    lock.current = true;
    wait(true);
    warn("");
    try {
      if (item && hosted) {
        const response = await fetch("/api/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            claim
              ? {
                  cart: claim,
                  review: (() => {
                    const copy = new URLSearchParams(params);
                    copy.delete("cart");
                    return copy.toString();
                  })(),
                }
              : { ...item, limit, region, zip },
          ),
        });
        if (response.status === 410) {
          claimCart(null);
          warn(
            "This cart was opened already or expired. Review the current listing to prepare a new checkout.",
          );
          return;
        }
        if (response.status === 409) {
          warn("Listing changed. Compare again before continuing.");
          pick(undefined);
          update(undefined);
          return;
        }
        if (!response.ok) throw Error();
        show(await response.json());
        return;
      }
      const data = await loadOffers(!!item);
      if (!mounted.current) return;
      update(data);
      if (item) {
        const current = matches(data, category, limit).find(
          (o) =>
            o.id === item.id &&
            o.merchant === item.merchant &&
            o.cents === item.cents &&
            o.name === item.name,
        );
        if (!current) throw Error();
        window.location.assign(current.checkout);
      }
    } catch {
      warn(
        item
          ? "Couldn’t verify the checkout. Check the product page or choose another offer."
          : "Couldn’t reach the stores. Please retry.",
      );
      if (!item) update(undefined);
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  const results = feed ? matches(feed, category, limit) : [];
  const shown = results.slice(0, 12);
  const other = results.find((o) => o.merchant !== results[0]?.merchant);
  if (other && !shown.includes(other)) shown.push(other);
  return (
    <>
      <h2>{selected ? "Review your cart" : "Shop with Spendwing"}</h2>
      <p>
        Real US stores · Spendwing finds the lowest listed price and prepares
        checkout. You decide whether to pay at the store.
      </p>
      {selected ? (
        <>
          <div className="receipt">
            <b>{selected.merchant}</b>
            <p>1 × {selected.name}</p>
            <h3>{money(selected.cents)}</h3>
            <p>
              Budget {money(limit)} · {money(limit - selected.cents)} before tax
              and shipping
            </p>
            <a href={selected.product} target="_blank" rel="noreferrer">
              View product <ArrowUpRight size={14} />
            </a>
          </div>
          {!quote ? (
            <>
              {claim && (
                <p>
                  Your agent prepared a private Shopify checkout. Open it once
                  within 10 minutes to review the estimate.
                </p>
              )}
              {hosted && !claim && (
                <>
                  <div className="shop-fields">
                    <label>
                      State (optional)
                      <input
                        placeholder="CA"
                        maxLength={2}
                        value={region}
                        disabled={busy}
                        onChange={(e) => state(e.target.value.toUpperCase())}
                      />
                    </label>
                    <label>
                      ZIP (optional)
                      <input
                        placeholder="95050"
                        maxLength={5}
                        inputMode="numeric"
                        value={zip}
                        disabled={busy}
                        onChange={(e) => postal(e.target.value)}
                      />
                    </label>
                  </div>
                  <p>
                    Enter both or leave both blank. Spendwing shares these
                    details with {selected.merchant} for a Shopify estimate. No
                    payment is made.
                  </p>
                </>
              )}
              <button
                className="dark full"
                disabled={
                  busy ||
                  Boolean(
                    (region || zip) &&
                    (!/^[A-Z]{2}$/.test(region) || !/^\d{5}$/.test(zip)),
                  )
                }
                onClick={() => void search(selected)}
              >
                {busy
                  ? "Checking availability…"
                  : hosted
                    ? claim
                      ? "Review agent checkout"
                      : "Prepare Shopify checkout"
                    : "Continue to " + selected.merchant}
              </button>
            </>
          ) : (
            <>
              <div className="receipt" role="status">
                <b>Shopify estimate · {selected.merchant}</b>
                <p>
                  Tax · {quote.tax === null ? "At checkout" : money(quote.tax)}
                </p>
                <p>
                  Shipping ·{" "}
                  {quote.shipping === null
                    ? "At checkout"
                    : money(quote.shipping)}
                </p>
                <h3>{money(quote.total)} so far</h3>
                <p>
                  {quote.over
                    ? money(quote.total - limit) +
                      " over budget. Handoff blocked."
                    : money(limit - quote.total) +
                      " left for any additional costs."}
                </p>
              </div>
              <p>
                Confirm delivery and the final total at the store. Spendwing
                cannot enforce the cap after handoff or confirm payment.
              </p>
              {quote.url && (
                <button
                  className="dark full"
                  onClick={() => window.location.assign(quote.url!)}
                >
                  Continue to {selected.merchant} <ArrowUpRight size={15} />
                </button>
              )}
            </>
          )}
          <button
            className="full"
            disabled={busy}
            onClick={() => {
              show(undefined);
              claimCart(null);
              pick(undefined);
              warn("");
            }}
          >
            Back to offers
          </button>
        </>
      ) : (
        <>
          <div className="shop-fields">
            <label>
              Noise-canceling
              <select
                disabled={busy}
                value={category}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="headphones">Headphones</option>
                <option value="earbuds">Earbuds</option>
              </select>
            </label>
            <Budget
              live
              value={budget}
              onChange={(v) => {
                if (!busy) set(v);
              }}
            />
          </div>
          {!limit && (
            <p role="alert">
              Enter a positive USD amount with up to two decimals.
            </p>
          )}
          <button
            className="dark full"
            disabled={busy || !limit}
            onClick={() => void search()}
          >
            {busy
              ? "Checking stores…"
              : feed
                ? "Refresh offers"
                : "Find the best price"}
          </button>
          {feed && (
            <>
              {feed.unavailable.length > 0 && (
                <p role="alert">Unavailable · {feed.unavailable.join(", ")}</p>
              )}
              <p role="status">
                {results.length
                  ? "Ranked by item price · Tax and shipping extra"
                  : "No matching offers within this limit."}
              </p>
              {results[0] && (
                <div className="receipt">
                  <b>My pick · {results[0].merchant}</b>
                  <p>
                    {results[0].name} for {money(results[0].cents)} leaves{" "}
                    {money(limit - results[0].cents)} for tax and shipping.
                    {other && other.cents > results[0].cents
                      ? " That’s " +
                        money(other.cents - results[0].cents) +
                        " less than the other store’s lowest price."
                      : ""}
                  </p>
                  <button
                    className="dark full"
                    onClick={() => pick(results[0])}
                    disabled={busy}
                  >
                    Review my pick
                  </button>
                </div>
              )}
              {shown.map((o, i) => (
                <button
                  key={o.merchant + o.id}
                  className={"quote " + (!i ? "winner" : "")}
                  disabled={busy}
                  onClick={() => pick(o)}
                >
                  <span>
                    {o.merchant} {!i && "· Best price"}
                    <span>{o.name}</span>
                  </span>
                  <span>
                    {money(o.cents)}
                    <span>Review →</span>
                  </span>
                </button>
              ))}
            </>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}
export function Shopping({ live, order }: { live: boolean; order?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  const close = () => (location.hash = "home");
  return (
    <dialog
      className="sw wallet-view shop"
      aria-label="Shop with Spendwing"
      ref={ref}
      onCancel={close}
    >
      <div className="flex">
        <span className="brand">
          <Brand />
        </span>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {order ? (
        <AgentShop practice={order === "#order"} />
      ) : (
        <>
          {" "}
          <div className="shop-switch">
            <a href="#trip" aria-current={!live ? "page" : undefined}>
              Film sandbox
            </a>
            <a href="#shop" aria-current={live ? "page" : undefined}>
              Live checkout
            </a>
          </div>
          {live ? <Live /> : <Trip />}{" "}
        </>
      )}
    </dialog>
  );
}
