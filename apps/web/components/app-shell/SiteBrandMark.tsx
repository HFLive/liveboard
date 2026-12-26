import { useId } from "react";
import "./site-brand-mark.css";

type SiteBrandMarkProps = {
  className?: string;
  tone: "light" | "dark";
};

export function BoardMascot({ tone }: Pick<SiteBrandMarkProps, "tone">) {
  const id = useId();
  const dark = tone === "dark";

  return (
    <svg
      aria-hidden="true"
      className="board-mascot"
      viewBox="0 0 64 64"
      width="100%"
      height="100%"
      fill="none"
      strokeLinecap="round"
    >
      <defs>
        <linearGradient id={`${id}-board`} x1="30%" y1="0%" x2="65%" y2="100%">
          <stop stopColor={dark ? "#10a376" : "#0d8b64"} />
          <stop offset="1" stopColor={dark ? "#067055" : "#07654f"} />
        </linearGradient>
        <linearGradient id={`${id}-eraser`} x2="100%" y2="25%">
          <stop stopColor="#ffca43" />
          <stop offset="1" stopColor="#ffa31b" />
        </linearGradient>
      </defs>
      <g className="board-mascot-body">
        <path
          d="M20 43L16.5 56M44 41L49 56"
          stroke={dark ? "#4caf94" : "#094837"}
          strokeWidth="6.5"
        />
        <g transform="translate(1.5 0) scale(.96) rotate(-6 32 30)">
          <path
            fill={`url(#${id}-board)`}
            d="M5 46V20C5 10.5 8.5 7 18 7H46C55.5 7 59 10.5 59 20V46Z"
          />
          <rect
            x="2"
            y="44"
            width="60"
            height="5.5"
            rx="2.75"
            fill={dark ? "#55c9a5" : "#0a5543"}
          />
          <path
            className="board-mascot-eraser"
            fill={`url(#${id}-eraser)`}
            d="M38.5 44L40 40Q40.75 38 43 38H51Q53.25 38 52.5 40L51 44Z"
          />
          <g stroke="#fffdf3" strokeWidth="4.5">
            <path
              className="board-mascot-eye"
              d="M21 18.5V22.5"
              strokeWidth="5.6"
            />
            <path
              className="board-mascot-squint"
              d="M17.25 21.5Q21 16 24.75 21.5"
            />
            <path d="M38.5 21.5Q42.25 16 46 21.5M24 30C28 35.5 36 35.5 40 30" />
          </g>
          <g className="board-mascot-blush" fill="#ffaaa0">
            <ellipse cx="15" cy="29" rx="4" ry="2.4" />
            <ellipse cx="49" cy="29" rx="4" ry="2.4" />
          </g>
        </g>
      </g>
      <path
        className="board-mascot-heart"
        fill="#ff707d"
        d="M57 1C48-4 48-11 53-11Q55.5-11 57-8.5Q58.5-11 61-11C66-11 66-4 57 1Z"
      />
    </svg>
  );
}

export function SiteBrandMark({ className = "", tone }: SiteBrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={`site-brand-mark ${className}`.trim()}
      data-brand-tone={tone}
      style={{ backgroundImage: `var(--site-brand-icon-${tone}, none)` }}
    >
      <BoardMascot tone={tone} />
    </span>
  );
}
