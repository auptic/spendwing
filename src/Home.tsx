import { useState, useEffect, useRef } from "react";
import {
  CirclePlay,
  X,
  ArrowRight,
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Terminal,
  Wallet as Icon,
  SlidersHorizontal,
  Repeat2,
} from "lucide-react";
import WalletArt from "./WalletArt";
import { Brand } from "./Brand";
import { Checkout } from "./Checkout";
import type { SKU } from "./wallet";
import "@fontsource-variable/inter";
import "./home.css";
import "./checkout.css";
function Skills() {
  const [agent, choose] = useState("OpenAI Codex");
  const [copied, set] = useState(false);
  const folder =
    agent === "OpenAI Codex" ? ".agents/skills/" : ".claude/skills/";
  const prompt =
    "Use the spendwing-checkout skill to preview $12 of sandbox compute. Show me the review link.";
  return (
    <section id="skills" className="skills">
      <div className="bound skillgrid">
        <div>
          <div className="eyebrow">
            <Terminal size={17} /> Agent skills
          </div>
          <h2>Bring your agent.</h2>
          <p>
            Download the skill and unzip it in your project’s{" "}
            <code>{folder}</code> folder. Open {agent} in the project and try
            the prompt.
          </p>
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
            <small>Node 22+ · Local demo</small>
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
        <CirclePlay size={21} /> Watch the film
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
          <button className="dark" onClick={() => (location.hash = "wallet")}>
            Open wallet <ArrowUpRight size={16} />
          </button>
        </div>
        <div className="hero">
          <div className="intro">
            <div className="eyebrow">
              <i /> Interactive sandbox
            </div>
            <h1>
              Save once.
              <br />
              Pay faster<span>.</span>
            </h1>
            <p>
              Save your payment and shipping details in one wallet. Check out in
              a click or give your AI agent a budget to spend.
            </p>
            <div className="actions">
              <button className="dark" onClick={start}>
                Try checkout <ArrowRight size={18} />
              </button>
              <a href="#agents">
                <Terminal size={18} />
                Try agent pay
              </a>
            </div>
            <ProductFilm />
          </div>
          <div className="visual">
            <WalletArt />
          </div>
        </div>
      </div>

      <section className="bound how" id="how">
        <div className="eyebrow">How it works</div>
        <h2>One wallet across stores.</h2>
        <div className="steps">
          {[
            [
              Icon,
              "Save your details",
              "Choose a sample card or bank account and shipping address. Try the demo without entering personal details.",
            ],
            [
              SlidersHorizontal,
              "Check out",
              "Your wallet fills in the details at each sample store. Review your order and pay with one click.",
            ],
            [
              Repeat2,
              "Stay in control",
              "Review receipts, switch your default card, and set limits for agent requests. Cancel a budget whenever you like.",
            ],
          ].map(([Symbol, title, body]) => {
            const Glyph = Symbol as typeof Icon;
            return (
              <div key={String(title)}>
                <Glyph />
                <h3>{String(title)}</h3>
                <p>{String(body)}</p>
              </div>
            );
          })}
        </div>
        <button
          className="under"
          onClick={() =>
            (location.hash = "checkout/coffee/" + crypto.randomUUID())
          }
        >
          Try a second store <ArrowUpRight size={17} />
        </button>
      </section>
      <Skills />
      <div className="bound end">
        <a href="#home" className="brand">
          <Brand />
        </a>
        <a
          className="under"
          href={
            import.meta.env.BASE_URL + (import.meta.env.DEV ? "lab" : "lab/")
          }
        >
          Invoice lab
        </a>
        <small>Build Break · Simulated payments only</small>
      </div>
      {(hash === "#wallet" || hash === "#agents") && (
        <Checkout key={hash} id={hash.slice(1)} sku="compute" />
      )}
      {request && (
        <Checkout key={hash} sku={request[1] as SKU} id={request[2]} />
      )}
    </div>
  );
}
