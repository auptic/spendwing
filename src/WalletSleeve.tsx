import { useState } from "react";
import { LockKeyhole, RotateCw, ShieldCheck, Wifi } from "lucide-react";
import { Mark } from "./Brand";
import { methods, money, products, type Wallet } from "./wallet";

type Props =
  { email: string } | { wallet: Wallet; remaining: number; method: number };

export default function WalletSleeve(props: Props) {
  const [back, flip] = useState(false);
  const wallet = "wallet" in props ? props.wallet : null;
  const method = "method" in props ? props.method : 0;
  const grant = wallet?.grant;
  return (
    <div className="sleeve">
      <button
        type="button"
        className="card-stack"
        aria-pressed={back}
        onClick={() => flip(!back)}
      >
        <span className="slot" aria-hidden="true" />
        <span className="bank-card" key={method} data-method={method}>
          <span className="rotor">
            <span className="card-face" aria-hidden={back}>
              <svg className="etch" viewBox="0 0 380 230" aria-hidden="true">
                {Array.from({ length: 48 }, (_, i) => (
                  <ellipse
                    key={i}
                    cx="338"
                    cy="134"
                    rx={65 + i * 1.55}
                    ry="184"
                    transform={"rotate(" + (i * 2 - 49) + " 338 134)"}
                  />
                ))}
              </svg>
              <span className="card-brand">
                <Mark size={26} /> Spendwing <Wifi size={20} />
              </span>
              <span
                className="card-value"
                key={"email" in props ? props.email : props.remaining}
              >
                {"email" in props ? (
                  <>
                    <LockKeyhole size={22} /> Demo wallet
                  </>
                ) : (
                  <>
                    <span>Available balance</span>
                    {money(props.remaining)}
                  </>
                )}
              </span>
              <span className="card-id">
                <svg viewBox="0 0 58 44" aria-hidden="true">
                  <path
                    d="M0 13H17L22 7H36L42 13H58M0 31H17L22 37H36L42 31H58M17 13V31M42 13V31M0 22H17M42 22H58M29 0V7M29 37V44"
                    stroke="#655842"
                    fill="none"
                  />
                </svg>
                {"email" in props ? props.email : methods[method]}
              </span>
            </span>
            <span className="card-face card-reverse" aria-hidden={!back}>
              <span>
                <ShieldCheck size={19} /> Demo controls
              </span>
              {wallet ? (
                <>
                  <span>
                    Per agent purchase <b>{money(wallet.limit)}</b>
                  </span>
                  <span>
                    {grant && grant.method === method
                      ? products[grant.sku].vendor
                      : "Agent budget"}{" "}
                    <b>
                      {grant && grant.method === method
                        ? money(grant.left) + " left"
                        : "Inactive"}
                    </b>
                  </span>
                </>
              ) : (
                <>
                  <span>
                    Starting balance <b>$100.00</b>
                  </span>
                  <span>
                    Payments <b>Simulated</b>
                  </span>
                </>
              )}
            </span>
          </span>
        </span>
        <span className="ribbed-pocket" aria-hidden="true">
          <Mark />
        </span>
        <span className="flip-hint">
          <RotateCw size={15} />
          {back ? "Show front" : "Flip card"}
        </span>
      </button>
    </div>
  );
}
