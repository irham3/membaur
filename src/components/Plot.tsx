import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useMemo, useRef, useSyncExternalStore, type PointerEvent } from "react";
import { alike, matches } from "../lib/analyze.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import type { Pool } from "../useFlows.ts";

gsap.registerPlugin(useGSAP);

export const MIN = 0.01;
export const MAX = 10_000;
const PAD = 36;
const NARROW = "(max-width: 640px)";
// A phone gets a taller, narrower canvas, so dots and labels stay readable instead of shrinking with the width.
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const isNarrow = () => window.matchMedia(NARROW).matches;

/** Amounts people type: whole above 100, one decimal above 10, two below. */
export const tidy = (amount: number) => Number(amount.toFixed(amount >= 100 ? 0 : amount >= 10 ? 1 : 2));

type Props = { pool: Pool; token: Token; pieces: number[]; onPick: (amount: number) => void };

export function Plot({ pool, token, pieces, onPick }: Props) {
  const scope = useRef<SVGSVGElement>(null);
  const flows = useMemo(() => pool.flows.filter((f) => f.token === token), [pool.flows, token]);
  const linked = useMemo(() => matches(flows), [flows]);
  const narrow = useSyncExternalStore(subscribe, isNarrow);
  const [W, H] = narrow ? [480, 420] : [1000, 290];
  const x = (amount: number) => (Math.log10(Math.min(MAX, Math.max(MIN, amount)) / MIN) / Math.log10(MAX / MIN)) * (W - PAD * 2) + PAD;
  const span = Math.max(1, pool.toTime - pool.fromTime);
  const y = (flow: Flow) => 20 + ((pool.toTime - flow.t) / span) * (H - 56);
  const isLike = (amount: number) => pieces.some((piece) => alike(amount, piece));

  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const position = (((event.clientX - box.left) / box.width) * W - PAD) / (W - PAD * 2);
    onPick(tidy(MIN * (MAX / MIN) ** Math.min(1, Math.max(0, position))));
  };

  useGSAP(
    () => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("circle", { opacity: 0, duration: 0.4, stagger: { amount: 0.9 }, ease: "power1.out" });
      });
    },
    { scope, dependencies: [token] },
  );

  return (
    <svg
      ref={scope}
      className="plot"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`${token} transfers in and out of the pool, by amount and age. ${linked.size} withdrawals match an earlier deposit.`}
      onClick={pick}
      onPointerMove={(event) => event.buttons === 1 && pick(event)}
    >
      {[0.01, 0.1, 1, 10, 100, 1000, 10000].map((tick) => (
        <g key={tick}>
          <line className="grid" x1={x(tick)} x2={x(tick)} y1={8} y2={H - 28} />
          <text x={x(tick)} y={H - 8} textAnchor="middle">
            {tick.toLocaleString("en-US")}
          </text>
        </g>
      ))}
      {flows.map((f, i) => (
        <circle
          key={`${f.tx}-${i}`}
          className={`${f.dir}${linked.has(f) ? " traced" : ""}${isLike(f.amount) ? " like" : ""}`}
          cx={x(f.amount)}
          cy={y(f)}
          r={(f.dir === "in" ? 6 : 4) + (isLike(f.amount) ? 2 : 0)}
        />
      ))}
      {pieces.map((amount, i) => (
        <line key={i} className="yours" x1={x(amount)} x2={x(amount)} y1={0} y2={H - 28} />
      ))}
    </svg>
  );
}
