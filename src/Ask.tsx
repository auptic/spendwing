import { BuySetup } from "./BuySetup";
import { ShopPayment } from "./ShopPayment";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, RotateCcw, Sparkles, X } from "lucide-react";
import { Brand } from "./Brand";
type Offer = {
  category: string;
  merchant: string;
  name: string;
  options?: string;
  product: string;
  image?: string;
  id: string;
  cents: number;
};
import { money } from "./wallet";
import "./ask.css";

type Filters = {
  query: string;
  category: string;
  budget: number;
  store: string;
  color: string;
};
type Answer = {
  text: string;
  ai?: boolean;
  filters?: Filters;
  offers?: Offer[];
};
type Turn = Answer & { message: string };
type Estimate = {
  total: number;
  tax: number | null;
  shipping: number | null;
  over: boolean;
  url?: string;
};
const examples = [
  "Find a travel backpack under $100",
  "Compare coffee mugs under $30",
  "Find a mechanical keyboard under $80",
];
export function Ask() {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, type] = useState("");
  const [pending, setPending] = useState("");
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const [review, pick] = useState<{
    offer: Offer;
    limit: number;
    estimate?: Estimate;
  }>();
  const last = turns[turns.length - 1];
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    return () => d.close();
  }, []);
  useEffect(() => {
    const el = log.current;
    if (!el) return;
    if (review) {
      el.scrollTop = error ? el.scrollHeight : 0;
      return;
    }
    const bubbles = el.querySelectorAll(".bubble");
    const target = bubbles[bubbles.length - 1];
    el.scrollTop = error
      ? el.scrollHeight
      : target
        ? el.scrollTop +
          target.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          4
        : 0;
  }, [turns, pending, busy, error, review]);
  async function ask(raw: string) {
    const message = raw.trim();
    if (!message || busy) return;
    const ref = message.match(
      /^(?:please )?(?:(?:buy|select|choose|review|prepare|show me|i want|i'll take) )?(?:the )?(first|second|third|fourth|1st|2nd|3rd|4th)(?: one| option| item)?[.!]?$/i,
    );
    if (ref && last?.offers?.length && last.filters) {
      const index =
        [
          "first",
          "second",
          "third",
          "fourth",
          "1st",
          "2nd",
          "3rd",
          "4th",
        ].indexOf(ref[1].toLowerCase()) % 4;
      const offer = last.offers[index];
      if (offer) pick({ offer, limit: Math.round(last.filters.budget * 100) });
      warn(offer ? "" : "Choose a listed item to review.");
      type("");
      return;
    }
    wait(true);
    setPending(message);
    warn("");
    type("");
    try {
      const res = await fetch("/api/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, prior: last?.filters }),
      });
      if (res.status === 429) {
        warn("Please wait a minute before asking again.");
        type(message);
        return;
      }
      if (!res.ok) throw Error();
      const answer = (await res.json()) as Answer;
      setTurns([
        ...turns.slice(-7),
        { ...answer, message, filters: answer.filters ?? last?.filters },
      ]);
    } catch {
      type(message);
      warn("I couldn’t reach the stores. Try again shortly.");
    } finally {
      wait(false);
      setPending("");
    }
  }
  async function prepare() {
    if (!review || busy) return;
    wait(true);
    warn("");
    try {
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...review.offer, limit: review.limit }),
      });
      if (!res.ok) throw Error();
      const estimate = (await res.json()) as Estimate;
      pick({ ...review, estimate });
    } catch {
      warn(
        "I couldn’t verify this checkout. Go back and refresh the offers before continuing.",
      );
    } finally {
      wait(false);
    }
  }
  function reset() {
    pick(undefined);
    warn("");
    type("");
    setTurns([]);
  }
  const close = () => (location.hash = "home");
  const estimate = review?.estimate;
  return (
    <dialog
      className="sw wallet-view shop ask"
      ref={dialog}
      aria-label="Ask Spendwing"
      onCancel={close}
    >
      <div className="flex">
        <span className="brand">
          <Brand />
        </span>
        <div>
          <button aria-label="Start over" disabled={busy} onClick={reset}>
            <RotateCcw size={17} />
          </button>
          <button aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
      </div>
      <div ref={log} className="conversation" aria-live="polite">
        {review ? (
          <>
            <h2>Review your pick</h2>
            <div className="receipt">
              <b>{review.offer.merchant}</b>
              {review.offer.image && (
                <img
                  className="review-photo"
                  src={review.offer.image}
                  referrerPolicy="no-referrer"
                  alt=""
                />
              )}
              <p>1 × {review.offer.name}</p>
              {review.offer.options && <p>{review.offer.options}</p>}
              <a href={review.offer.product} target="_blank" rel="noreferrer">
                View store listing <ArrowUpRight size={14} />
              </a>
              <h3>{money(review.offer.cents)}</h3>
              <p>Budget {money(review.limit)}</p>
            </div>
            {estimate ? (
              <>
                <b>Shopify estimate</b>
                <p>
                  Shipping ·{" "}
                  {estimate.shipping === null
                    ? "At checkout"
                    : money(estimate.shipping)}
                </p>
                <p>
                  Tax ·{" "}
                  {estimate.tax === null ? "At checkout" : money(estimate.tax)}
                </p>
                <h3>{money(estimate.total)} so far</h3>
                {estimate.over ? (
                  <p role="alert">
                    This exceeds your budget. Nothing was purchased.
                  </p>
                ) : (
                  <>
                    <p>
                      Confirm the final total and delivery at the store.
                      Spendwing can’t enforce your budget there.
                    </p>
                    {estimate.url && (
                      <a
                        className="dark full"
                        href={estimate.url}
                        rel="noreferrer"
                      >
                        Continue to {review.offer.merchant}{" "}
                        <ArrowUpRight size={16} />
                      </a>
                    )}
                  </>
                )}
              </>
            ) : (
              <ShopPayment
                offer={review.offer}
                limit={review.limit}
                busy={busy}
                wait={wait}
              >
                <p>
                  Guest checkout creates an unpaid cart. You finish payment at
                  the store.
                </p>
                <button
                  disabled={busy}
                  className="dark full"
                  onClick={() => void prepare()}
                >
                  {busy ? "Checking the store…" : "Prepare Shopify checkout"}
                </button>
              </ShopPayment>
            )}
            <button
              disabled={busy}
              className="full"
              onClick={() => {
                pick(undefined);
                warn("");
              }}
            >
              Back to conversation
            </button>
          </>
        ) : (
          <>
            {!turns.length && !pending && (
              <>
                <div className="ask-icon">
                  <Sparkles size={23} />
                </div>
                <h2>Buy for me</h2>
                <p>
                  Tell me what to buy and your budget in US dollars. You choose
                  the item before I place an order.
                </p>
                <BuySetup />
                <div className="suggestions">
                  {examples.map((x) => (
                    <button key={x} disabled={busy} onClick={() => void ask(x)}>
                      {x}
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              </>
            )}
            {turns.map((turn, i) => (
              <div key={i}>
                <div className="bubble">{turn.message}</div>
                <div className="reply">
                  <Sparkles size={16} />
                  <p>{turn.text}</p>
                </div>
                {turn.ai === false && (
                  <small>AI unavailable · Basic search results</small>
                )}
                {turn === last &&
                  !pending &&
                  turn.offers?.map((o) => (
                    <button
                      key={o.id + o.merchant}
                      className="quote result-card"
                      disabled={busy}
                      onClick={() => {
                        warn("");
                        pick({
                          offer: o,
                          limit: Math.round(turn.filters!.budget * 100),
                        });
                      }}
                    >
                      {o.image && (
                        <img
                          src={o.image}
                          alt=""
                          referrerPolicy="no-referrer"
                          loading="lazy"
                        />
                      )}
                      <span className="result-copy">
                        <b>{o.merchant}</b>
                        <span>{o.name}</span>
                        {o.options && <span>{o.options}</span>}
                      </span>
                      <span>
                        {money(o.cents)}
                        <span>Review →</span>
                      </span>
                    </button>
                  ))}
              </div>
            ))}
            {pending && (
              <>
                <div className="bubble">{pending}</div>
                <p role="status">Checking your request and live prices…</p>
              </>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
      </div>
      {!review && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(draft);
            }}
          >
            <input
              aria-label="Ask Spendwing"
              value={draft}
              maxLength={320}
              autoComplete="off"
              placeholder={
                last ? "Refine your search…" : "What should I buy for you?"
              }
              onChange={(e) => type(e.target.value)}
              disabled={busy}
            />
            <button
              className="dark"
              aria-label="Send"
              disabled={busy || !draft.trim()}
            >
              <ArrowUp size={20} />
            </button>
          </form>
          <small>
            Keep personal and payment details out of chat.{" "}
            <a href="#shop">Audio deals</a>
          </small>
        </>
      )}
    </dialog>
  );
}
