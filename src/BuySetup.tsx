import { useState, useEffect } from "react";
import { money } from "./wallet";

type Access = { enabled: boolean; connected?: boolean; delegated?: boolean };
export function BuySetup() {
  const [access, set] = useState<Access>();
  const [budget, edit] = useState("");
  const [pending, wait] = useState(false);
  const [url, link] = useState("");
  const [notice, message] = useState("");
  useEffect(() => {
    let active = true;
    const refresh = () =>
      void fetch("/oauth/shop/status", { cache: "no-store" })
        .then(async (r) => {
          if (!r.ok) throw Error();
          const state = await r.json();
          if (active) set(state);
        })
        .catch(() => {
          if (active) set({ enabled: false });
        });
    refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
    };
  }, []);
  const limit = /^\d{1,5}(\.\d{1,2})?$/.test(budget)
    ? Math.round(Number(budget) * 100)
    : 0;
  async function propose() {
    if (!limit || pending) return;
    wait(true);
    message("");
    try {
      const r = await fetch("/oauth/shop/permission", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ limit }),
      });
      if (!r.ok) throw Error();
      const result = await r.json();
      if (result.status === "existing")
        message(
          "You already have a Shop permission on file. Check its status in Shop. No changes made.",
        );
      else if (result.status === "pending" && result.url) link(result.url);
      else throw Error();
    } catch {
      message(
        "Couldn’t confirm setup. Check Shop before requesting another limit.",
      );
    } finally {
      wait(false);
    }
  }
  if (!access) return <p role="status">Checking purchase options…</p>;
  if (!access.enabled)
    return (
      <section className="buy-intro">
        <p>
          Live agent purchases are unavailable. Try a practice order with sample
          funds, or search real stores and pay at checkout.
        </p>
        <a className="dark full" href="#order">
          Try Buy for me · Practice
        </a>
      </section>
    );
  if (!access.connected)
    return (
      <form
        className="shop-connect"
        action="/oauth/shop/start"
        method="post"
        target="_blank"
        rel="noopener"
      >
        <p>
          Connect Shop to order from eligible stores. Signing in won’t authorize
          a purchase.
        </p>
        <button className="dark full">Connect Shop</button>
      </form>
    );
  if (!access.delegated)
    return (
      <p>
        Shop connected. You’ll review the final total and approve payment for
        each order.
      </p>
    );
  return (
    <details className="buy-intro">
      <summary>Set up agent spending</summary>
      <p>
        Choose a total USD limit for purchases you request across participating
        Shopify stores. It won’t renew. Shop uses your preferred card. You can
        review and approve the permission in Shop.
      </p>
      {!url && !notice && (
        <>
          <label>
            Total spending limit (USD)
            <input
              inputMode="decimal"
              value={budget}
              disabled={pending}
              onChange={(e) => edit(e.target.value)}
            />
          </label>
          <button
            className="dark full"
            disabled={pending || !limit}
            onClick={() => void propose()}
          >
            {pending
              ? "Checking…"
              : limit
                ? "Request a " + money(limit) + " limit"
                : "Enter a limit"}
          </button>
        </>
      )}
      {url && (
        <>
          <a className="dark full" href={url} target="_blank" rel="noreferrer">
            Review permission in Shop
          </a>
          <p>
            Return here after approval. I’ll verify your permission when you
            choose an item.
          </p>
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </details>
  );
}
