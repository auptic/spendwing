import { wing } from "./Brand";
export default function WalletArt() {
  return (
    <svg className="art" viewBox="0 0 680 610" aria-hidden="true">
      <defs>
        <linearGradient id="graphite" x2=".94" y2="1">
          <stop stopColor="#49494c" />
          <stop offset=".32" stopColor="#212224" />
          <stop offset=".72" stopColor="#070709" />
          <stop offset="1" stopColor="#393b3a" />
        </linearGradient>
        <linearGradient id="foil" x2="1" y2=".5">
          {[
            "#747678",
            "#efeee6",
            "#cbd2db",
            "#898c94",
            "#fafaff",
            "#a1a4aa",
          ].map((c, i) => (
            <stop key={c} offset={i / 5} stopColor={c} />
          ))}
        </linearGradient>
        <linearGradient id="plastic" x2=".14" y2="1">
          <stop stopColor="#ff8543" stopOpacity=".83" />
          <stop offset=".22" stopColor="#ff5311" stopOpacity=".91" />
          <stop offset=".7" stopColor="#ff4703" />
          <stop offset="1" stopColor="#e32d00" />
        </linearGradient>
        <linearGradient id="edge" x2="0" y2="1">
          <stop stopColor="#ffc8a5" />
          <stop offset=".48" stopColor="#ff5b20" />
          <stop offset="1" stopColor="#982100" />
        </linearGradient>
        <pattern id="rib" width="6" height="10" patternUnits="userSpaceOnUse">
          <path d="M1 0V10" stroke="#ffe0ad" strokeWidth="1.4" opacity=".55" />
          <path d="M4 0V10" stroke="#7e1c00" strokeWidth="1.6" opacity=".5" />
        </pattern>
        <filter id="shadow" x="-50%" y="-60%" width="200%" height="230%">
          <feGaussianBlur stdDeviation="18" />
        </filter>
        <filter id="grain">
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".77"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <clipPath id="silver">
          <rect width="423" height="268" rx="24" />
        </clipPath>
        <clipPath id="card">
          <rect width="446" height="278" rx="24" />
        </clipPath>
        <path
          id="pocket"
          d="M0 65 Q0 33 34 33 H167 C212 33 216 0 261 0 H469 Q499 0 499 32 V206 Q499 244 462 244 H38 Q0 244 0 206Z"
        />
      </defs>
      <ellipse
        cx="328"
        cy="537"
        rx="224"
        ry="27"
        fill="#772408"
        opacity=".21"
        filter="url(#shadow)"
        transform="rotate(-6 328 537)"
      />
      <g transform="rotate(-7 340 300)">
        <rect
          x="89"
          y="207"
          width="500"
          height="309"
          rx="42"
          fill="#aa2702"
          stroke="#ff6b30"
          strokeWidth="8"
        />
        <g
          className="foil-card"
          transform="translate(175 96) rotate(17 208 130)"
        >
          <rect
            width="423"
            height="268"
            rx="24"
            fill="url(#foil)"
            stroke="#999"
            strokeWidth="2"
          />
          <path d="M0 60H423" stroke="#181818" strokeWidth="49" />
          <g clipPath="url(#silver)">
            <rect width="423" height="268" filter="url(#grain)" opacity=".14" />
          </g>
        </g>
        <g
          className="wing-card"
          transform="translate(71 97) rotate(-9 223 139)"
        >
          <rect
            y="5"
            width="446"
            height="278"
            rx="24"
            fill="#080709"
            stroke="#383333"
            strokeWidth="3"
          />
          <rect
            width="446"
            height="278"
            rx="24"
            fill="url(#graphite)"
            stroke="url(#foil)"
            strokeWidth="1.7"
          />
          <g clipPath="url(#card)">
            {Array.from({ length: 60 }, (_, i) => (
              <ellipse
                key={i}
                cx={358 + i * 0.73}
                cy={126 + i * 0.85}
                rx={72 + i * 1.4}
                ry={170}
                transform={"rotate(" + (i * 1.6 - 35) + " 360 165)"}
                stroke="url(#foil)"
                fill="none"
                opacity=".65"
                strokeWidth=".85"
              />
            ))}
            <rect width="446" height="278" filter="url(#grain)" opacity=".13" />
          </g>
          <path
            d={wing}
            transform="translate(28 25) scale(1.15)"
            fill="white"
          />
          <text
            x="77"
            y="58"
            fontWeight="650"
            fontSize="27"
            letterSpacing="-1.5"
            fill="white"
          >
            Spendwing
          </text>
          <g transform="translate(36 119)">
            <rect width="58" height="44" rx="9" fill="url(#foil)" />
            <path
              d="M0 13H17L22 7H36L42 13H58M0 31H17L22 37H36L42 31H58M17 13V31M42 13V31M0 22H17M42 22H58M29 0V7M29 37V44"
              stroke="#555"
              fill="none"
            />
          </g>
          <text x="35" y="193" fill="white" fontSize="20" letterSpacing="3">
            •••• 0284
          </text>
        </g>
        <g transform="translate(90 289)">
          <use
            href="#pocket"
            y="6"
            fill="#c53005"
            stroke="#9c2200"
            strokeWidth="2"
          />
          <use
            href="#pocket"
            fill="url(#plastic)"
            stroke="url(#edge)"
            strokeWidth="6"
          />
          <use
            href="#pocket"
            fill="url(#rib)"
            opacity=".75"
            stroke="#ffab75"
            strokeWidth="1.6"
          />
          <path d="M41 211H454" stroke="#ff9c46" opacity=".32" />
          <g transform="translate(405 150) scale(1.55)">
            <path d={wing} transform="translate(0 1)" fill="#ff9555" />
            <path d={wing} fill="#be3306" />
          </g>
        </g>
      </g>
    </svg>
  );
}
