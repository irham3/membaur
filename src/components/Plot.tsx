import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { useMemo, useRef, useSyncExternalStore } from "react";
import { traceable } from "../lib/analyze.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import type { Pool } from "../useFlows.ts";

gsap.registerPlugin(useGSAP);

const MIN = 0.01;
const MAX = 10_000;
const NARROW = "(max-width: 640px)";
// A phone gets a taller, narrower canvas, so dots and labels stay readable instead of shrinking with the width.
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(NARROW);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};
const isNarrow = () => window.matchMedia(NARROW).matches;

type Props = { pool: Pool; token: Token; pieces: number[] };

export function Plot({ pool, token, pieces }: Props) {
  const scope = useRef<SVGSVGElement>(null);
  const flows = useMemo(() => pool.flows.filter((f) => f.token === token), [pool.flows, token]);
  const traced = useMemo(() => traceable(flows), [flows]);
  const narrow = useSyncExternalStore(subscribe, isNarrow);
  const [W, H] = narrow ? [480, 440] : [1000, 360];
  const x = (amount: number) => (Math.log10(Math.min(MAX, Math.max(MIN, amount)) / MIN) / Math.log10(MAX / MIN)) * (W - 72) + 36;
  const span = Math.max(1, pool.toTime - pool.fromTime);
  const y = (flow: Flow) => 24 + ((pool.toTime - flow.t) / span) * (H - 60);
  useGSAP(
    () => {
      gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("circle", { opacity: 0, duration: 0.3, stagger: { amount: 0.7 }, ease: "power1.out" });
      });
    },
    { scope, dependencies: [token] },
  );

  return (
    <svg ref={scope} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${token} transfers in and out of the pool, by amount and age. ${traced.size} withdrawals match an earlier deposit.`}>
      {[0.01, 0.1, 1, 10, 100, 1000, 10000].map((tick) => (
        <g key={tick}>
          <line className="grid" x1={x(tick)} x2={x(tick)} y1={12} y2={H - 28} />
          <text x={x(tick)} y={H - 10} textAnchor="middle">
            {tick.toLocaleString("en-US")}
          </text>
        </g>
      ))}
      {flows.map((f, i) => (
        <circle key={`${f.tx}-${i}`} className={`${f.dir}${traced.has(f) ? " traced" : ""}`} cx={x(f.amount)} cy={y(f)} r={f.dir === "in" ? 6 : traced.has(f) ? 5.5 : 4} />
      ))}
      {pieces.map((amount, i) => (
        <line key={i} className="yours" x1={x(amount)} x2={x(amount)} y1={8} y2={H - 28} />
      ))}
    </svg>
  );
}
