import NumberFlow from "@number-flow/react";
import { ArrowRight, CaretLeft, CaretRight } from "@phosphor-icons/react";
import * as Slider from "@radix-ui/react-slider";
import type { Ref } from "react";
import { cleanAmount, date } from "../lib/format.ts";
import type { Token } from "../lib/sqd.ts";
import { amountAt, POLES, share } from "../scene/scale.ts";
import type { Pool } from "../useFlows.ts";

const EXAMPLES = [100, 1];

function verdict(count: number) {
  if (count === 0) return "Easy for outsiders to link to you";
  return count < 5 ? "Still easy for outsiders to link to you" : "Hard for outsiders to link by amount";
}

/** The boots that stand on the scale. Drawn from behind, toes away from the reader. */
function Boots() {
  return (
    <svg viewBox="0 0 92 84" width="92" height="84" aria-hidden="true">
      {[0, 46].map((x, i) => (
        <g key={x} transform={`translate(${x} 0)${i ? " translate(46 0) scale(-1 1)" : ""}`}>
          <ellipse cx="24" cy="76" rx="20" ry="6" fill="#4f70ae" opacity=".45" />
          <path d="M10 8h27l1 40c4 6 6 13 5 23H6c-1-10 0-17 4-23z" fill="#d63a16" />
          <path d="M10 8h9v40c-3 6-4 13-3 23H6c-1-10 0-17 4-23z" fill="#a92a0d" />
          <path d="M5 68h39v7H5z" fill="#22344f" />
          <path d="M7 3h33v11H7z" fill="#fff6ea" />
          <path d="M22 15h5v36h-5z" fill="#8e2109" />
        </g>
      ))}
    </svg>
  );
}

type Props = {
  token: Token; amount: string; count: number; payouts: number; away: boolean;
  pool: Pool | null; error: string | null; rail: Ref<HTMLDivElement>;
  onAmount: (amount: string) => void; onExample: (amount: string) => void; onDrop: () => void;
};

export function Hero({ token, amount, count, payouts, away, pool, error, rail, onAmount, onExample, onDrop }: Props) {
  const value = Number(amount) || 0;
  return (
    <section id="field" data-stage className="hero">
      <div className="hero-text">
        <h1>Private payments on BNB Chain</h1>
        <p className="lead">Pay a supplier or a freelancer through Hinkal's shielded pool. An unusual amount can still link you, so check it before you send.</p>
        <p className="pay">
          <label htmlFor="amount">Pay</label>
          <input id="amount" inputMode="decimal" value={amount} onChange={(e) => onAmount(cleanAmount(e.target.value))} style={{ width: `${Math.max(3, amount.length) * 0.6 + 0.7}em` }} />
          <span>{token}</span>
          <span className="examples">
            {EXAMPLES.map((example) => (
              <button key={example} type="button" className="plain" aria-pressed={value === example} onClick={() => onExample(String(example))}>
                Try {example}
              </button>
            ))}
          </span>
        </p>
        {error ? (
          <p className="answer" role="alert">
            <span>{error}</span> <button type="button" className="board" onClick={() => location.reload()}>Try again</button>
          </p>
        ) : (
          <p className="answer" aria-live="polite">
            <b>{pool ? <NumberFlow value={count} /> : "–"}</b>
            <span>
              {pool ? `of ${payouts} payouts since ${date(pool.fromTime)} were similar` : "Reading past payouts"}
              <strong>{pool ? verdict(count) : ""}</strong>
            </span>
          </p>
        )}
        <a className="board go" href="#plan">Set up this payment <ArrowRight weight="bold" size={18} aria-hidden /></a>
      </div>
      <div ref={rail} className={`rail${away ? " away" : ""}`}>
        <Slider.Root
          className="slider" min={0} max={1} step={0.002} value={[share(value)]}
          onValueChange={([position = 0]) => onAmount(String(amountAt(position)))}
          onValueCommit={onDrop}
        >
          <Slider.Track className="slider-track" />
          <span className="ticks" aria-hidden="true">{POLES.map((power) => <span key={power}>{(10 ** power).toLocaleString("en-US")}</span>)}</span>
          <Slider.Thumb className="thumb" aria-label="Amount" aria-valuetext={`${amount} ${token}`}>
            <span className="boots"><span className="sign">Who you pay</span><span className="pull"><CaretLeft weight="fill" size={20} aria-hidden /><Boots /><CaretRight weight="fill" size={20} aria-hidden /></span></span>
          </Slider.Thumb>
        </Slider.Root>
      </div>
    </section>
  );
}
