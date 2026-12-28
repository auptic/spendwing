import { useState, useEffect, useRef } from "react";
import {
  Play,
  BadgeCheck,
  X,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Terminal,
  ShoppingBag as Icon,
  SlidersHorizontal,
  ReceiptText,
} from "lucide-react";
import WalletArt from "./WalletArt";
import { Brand } from "./Brand";
import { Checkout } from "./Checkout";
import type { SKU } from "./wallet";
import "@fontsource-variable/inter";
import "./home.css";
import "./checkout.css";
import { Ask } from "./Ask";
import { Shopping } from "./Shopping";
import "./payments.css";
function Skills() {
  const [agent, choose] = useState("OpenAI Codex");
  const [copied, set] = useState(false);
  const folder =
    agent === "OpenAI Codex" ? ".agents/skills/" : ".claude/skills/";
  const prompt =
    "Use spendwing-checkout to find noise-canceling headphones within $100 at JLab and Skullcandy. Compare the cheapest at each store and give me the Spendwing review link for the best deal. Don’t pay.";
  return (
    <section id="skills" className="skills">
      <div className="bound skillgrid">
        <div>
          <div className="eyebrow">
            <Terminal size={17} /> Agent skills
          </div>
          <h2>Connect your agent.</h2>
          <p>
            Unzip the skill into <code>{folder}</code> in your project. Open{" "}
            {agent} to compare live offers. No Stripe login is needed.
          </p>
          <details className="link-setup">
            <summary>Connect an MCP agent</summary>
            <p>
              Add this remote server to a compatible agent using Streamable
              HTTP. Ask it to use compare_offers. Choose one offer, then ask it
              to run prepare_checkout and return your private review link.
            </p>
            <code>https://spendwing.joshwilliams-research.workers.dev/mcp</code>
          </details>
          <details className="link-setup">
            <summary>Optional Stripe Link setup</summary>
            <p>
              In the extracted spendwing-checkout folder, run these commands
              with Node 24. Approve the device directly in Link.
            </p>
            <code>npm ci --ignore-scripts</code>
            <code>node scripts/link.mjs connect</code>
            <code>node scripts/link.mjs check</code>
            <p>
              The last command searches for headphones to check live catalog
              access. It won’t start checkout. If access is unconfirmed, use the
              store links in the shopping comparison.
            </p>
            <p>
              In-agent checkout requires a Stripe gateway invitation. Set a
              total budget for one order, including shipping and tax. Approve in
              Link, or use a funded Link balance with an eligible app and
              approval policy.
            </p>
            <a
              href="https://docs.stripe.com/agentic-commerce/agents/link-agent-wallet/ucp-checkout"
              target="_blank"
              rel="noreferrer"
            >
              Stripe access requirements <ArrowUpRight size={14} />
            </a>
          </details>
          <a
            className="under"
            href={import.meta.env.BASE_URL + "spendwing-checkout.zip"}
            download
          >
            <Download size={17} />
            Download skill
          </a>
        </div>
        <div className="terminal">
          <div className="tabs">
            {["OpenAI Codex", "Claude Code"].map((a) => (
              <button
                key={a}
                aria-pressed={a === agent}
                onClick={() => {
                  choose(a);
                  set(false);
                }}
              >
                {a}
              </button>
            ))}
          </div>
          <div className="prompt">
            <span>›</span>
            {prompt}
          </div>
          <div className="flex">
            <small>Shopify · Node 22+</small>
            <button
              onClick={() => {
                void navigator.clipboard
                  .writeText(prompt)
                  .then(() => set(true))
                  .catch(() => window.prompt("Copy prompt", prompt));
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied ? "Copied" : "Copy prompt"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
function ProductFilm() {
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<HTMLVideoElement>(null);
  const film = import.meta.env.BASE_URL + "spendwing";
  return (
    <>
      <button
        className="watch-film"
        aria-haspopup="dialog"
        onClick={() => {
          dialog.current?.showModal();
          void player.current?.play().catch(() => {
            // Native controls remain available when autoplay is blocked.
          });
        }}
      >
        <Play fill="currentColor" size={16} /> Watch the film{" "}
        <span aria-hidden="true">0:44</span>
      </button>
      <dialog
        className="product-film"
        ref={dialog}
        aria-label="Spendwing shopping concept"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
        onClose={() => player.current?.pause()}
      >
        <div className="flex">
          <small>Shopping concept · Simulated purchase</small>
          <button
            aria-label="Close film"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        <video
          ref={player}
          controls
          playsInline
          preload="none"
          poster={film + ".jpg"}
          src={film + ".mp4"}
        >
          <track
            kind="captions"
            srcLang="en"
            label="English"
            src={film + ".vtt"}
          />
        </video>
      </dialog>
    </>
  );
}

export default function Home() {
  const [hash, update] = useState(location.hash);
  useEffect(() => {
    const changed = () => update(location.hash);
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  const request = hash.match(
    /^#checkout\/(compute|search|inference|notebook|coffee)\/([\da-f-]{36})$/,
  );
  const start = () =>
    (location.hash = "checkout/notebook/" + crypto.randomUUID());
  return (
    <div className="landing" id="home">
      <div className="stage">
        <div className="bound">
          <div className="top">
            <a href="#home" className="brand">
              <Brand />
            </a>
            <div className="links">
              <a href="#how">How it works</a>
              <a href="#skills">Agent skills</a>
              <a href="#agents">Agent payments</a>
            </div>
            <button
              className="open-wallet"
              onClick={() => (location.hash = "wallet")}
            >
              Open wallet <ArrowUpRight size={16} />
            </button>
          </div>
          <div className="hero">
            <div className="intro">
              <div className="eyebrow">
                <i /> Agent payments
              </div>
              <h1>
                Give your AI
                <br />
                agent a <span>wallet.</span>
              </h1>
              <p>
                Tell your AI agent what to buy and how much it can spend. It can
                place the order and pay for you.
              </p>
              <div className="actions">
                <a
                  href={
                    import.meta.env.BASE_URL === "/"
                      ? "#ask"
                      : "https://spendwing.joshwilliams-research.workers.dev/#ask"
                  }
                >
                  Buy for me <ArrowRight size={18} />
                </a>
                <ProductFilm />
              </div>
            </div>
            <div className="visual">
              <svg className="rays" viewBox="0 0 1000 720" aria-hidden="true">
                <defs>
                  <linearGradient id="copper">
                    <stop stopColor="#ff5925" stopOpacity="0" />
                    <stop offset=".54" stopColor="#ff5925" />
                    <stop offset=".75" stopColor="#ffa660" />
                    <stop offset="1" stopColor="#fd500f" />
                  </linearGradient>
                </defs>
                {Array.from({ length: 42 }, (_, i) => (
                  <path
                    key={i}
                    d={`M0 ${602 + i * 3} C 410 ${710 - i * 10} 645 ${287 + i * 11} 1010 ${i * 6 - 120}`}
                    fill="none"
                    stroke="url(#copper)"
                    strokeWidth=".85"
                    opacity={0.6 - i * 0.013}
                  />
                ))}
              </svg>
              <a
                className="hero-wallet"
                href="#wallet"
                aria-label="Open demo wallet"
              >
                <WalletArt />
              </a>
              <div className="order-preview" aria-label="Example from the film">
                <img
                  src={import.meta.env.BASE_URL + "headphones.webp"}
                  alt=""
                  width="52"
                  height="52"
                />
                <div>
                  Headphones{" "}
                  <span>
                    <BadgeCheck size={15} /> Demo purchase
                  </span>
                </div>
                <div>
                  $89.00<span>of $100</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <section className="bound how" id="how">
        <div className="eyebrow">How it works</div>
        <h2>You set the limit. Your agent buys.</h2>
        <div className="steps">
          {(
            [
              [
                Icon,
                "Choose a purchase",
                "Ask for a product, size or color. Compare listings across Shopify stores and check the exact variant.",
                "Audio deals",
                "#shop",
              ],
              [
                SlidersHorizontal,
                "Set a limit",
                "Set your budget in dollars. Before your agent pays, it checks the full total, including tax and shipping.",
                "Try agent pay",
                "#agents",
              ],
              [
                ReceiptText,
                "Buy for me",
                "With your permission, Spendwing places the order and shows your receipt. If the store needs you to finish checkout, you’ll get a link.",
                "Practice an agent purchase",
                import.meta.env.BASE_URL === "/"
                  ? "#order"
                  : "https://spendwing.joshwilliams-research.workers.dev/#order",
              ],
            ] as const
          ).map(([Glyph, title, body, label, href]) => (
            <div key={title}>
              <Glyph />
              <h3>{title}</h3>
              <p>{body}</p>
              <a className="under" href={href}>
                {label} <ArrowUpRight size={16} />
              </a>
            </div>
          ))}
        </div>
      </section>
      <Skills />
      <div className="bound end">
        <a href="#home" className="brand">
          <Brand />
        </a>
        <button className="under" onClick={start}>
          Try checkout
        </button>
        <button
          className="under"
          onClick={() =>
            (location.hash = "checkout/coffee/" + crypto.randomUUID())
          }
        >
          Try a second store
        </button>
        <a
          className="under"
          href={
            import.meta.env.BASE_URL + (import.meta.env.DEV ? "lab" : "lab/")
          }
        >
          Invoice lab
        </a>
        <small>Build Break · Guest checkout paid at the store</small>
      </div>
      {hash === "#ask" && <Ask />}
      {(hash === "#order" ||
        /^#purchase(?:\?link=(?:failed|cancelled))?$/.test(hash) ||
        hash === "#trip" ||
        /^#shop(?:\?|$)/.test(hash)) && (
        <Shopping
          order={
            hash.startsWith("#purchase")
              ? "#purchase"
              : hash === "#order"
                ? hash
                : undefined
          }
          key={hash}
          live={hash !== "#trip"}
        />
      )}
      {(hash === "#wallet" || hash === "#agents") && (
        <Checkout key={hash} id={hash.slice(1)} sku="compute" />
      )}
      {request && (
        <Checkout key={hash} sku={request[1] as SKU} id={request[2]} />
      )}
    </div>
  );
}
