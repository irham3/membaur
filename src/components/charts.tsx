import { useMemo } from "react";
import { money } from "../lib/format.ts";
import type { Flow } from "../lib/sqd.ts";
import { POLES, share } from "../scene/scale.ts";
import { useWidth } from "./useWidth.ts";

const DAY = 86400;
const MAX_MARKS = 8;
const NARROW = 420;
/** Height kept free for the amounts above the dots. */
const LABELS = 64;

/** Every past payout on the amount scale, with your amounts standing on it. */
export function AmountChart({ payouts, amounts }: { payouts: Flow[]; amounts: number[] }) {
  const [box, width] = useWidth<HTMLDivElement>(620);
  const narrow = width < NARROW, height = 214, floor = height - 26, dot = narrow ? 6 : 8.4;
  const x = (amount: number) => 14 + (width - 28) * share(amount);
  const dots = useMemo(() => {
    const piles = new Map<number, number>();
    const placed = payouts.map((flow) => {
      const column = Math.round((14 + (width - 28) * share(flow.amount)) / dot), level = piles.get(column) ?? 0;
      piles.set(column, level + 1);
      return { column, level };
    });
    // A tall pile is squeezed, so it stays below the labels.
    const rise = Math.min(dot, (floor - LABELS) / Math.max(1, ...piles.values()));
    return placed.map(({ column, level }) => ({ cx: column * dot, cy: floor - 6 - level * rise }));
  }, [payouts, width, dot, floor]);
  const marks = [...new Set(amounts)].sort((a, b) => a - b).slice(0, MAX_MARKS).reduce<{ amount: number; at: number; lift: number }[]>((all, amount) => {
    const before = all.at(-1), at = x(amount);
    return [...all, { amount, at, lift: before && at - before.at < 52 ? (before.lift + 17) % 51 : 0 }];
  }, []);
  return (
    <div ref={box}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Past payouts on a scale from 0.01 to 10,000, with your amounts marked">
        {dots.map(({ cx, cy }, i) => <circle key={i} cx={cx} cy={cy} r={dot * 0.43} fill="#8d959d" />)}
        {marks.map(({ amount, at, lift }) => <path key={amount} d={`M${at} ${59 - lift}V${floor}`} stroke="#c9200f" strokeWidth="2.5" />)}
        {marks.map(({ amount, at, lift }) => <text key={amount} className="yours" x={at} y={53 - lift} textAnchor={at > width - 40 ? "end" : "middle"}>{money(amount)}</text>)}
        {POLES.map((power, i) => (narrow && i % 2 ? null : (
          <text key={power} x={x(10 ** power)} y={height - 5} textAnchor={i === POLES.length - 1 ? "end" : i ? "middle" : "start"}>{(10 ** power).toLocaleString("en-US")}</text>
        )))}
      </svg>
    </div>
  );
}

/** The last recorded day of the pool, with your payout window laid over it. */
export function DayChart({ flows, until, seconds, pieces, payer }: { flows: Flow[]; until: number; seconds: number; pieces: number; payer: string }) {
  const [box, width] = useWidth<HTMLDivElement>(620);
  const room = width - 16, x = (part: number) => 8 + room * part, part = seconds / DAY, count = Math.min(MAX_MARKS, pieces);
  return (
    <div ref={box} className="day">
      <svg viewBox={`0 0 ${width} 74`} role="img" aria-label="The last recorded day of pool transfers, with your payment on it">
        <rect x="8" y="8" width={room} height="38" rx="5" fill="#eef0f2" />
        <rect className="glide" x="8" y="8" height="38" rx="5" fill="#d3d9de" style={{ width: Math.max(6, room * part) }} />
        {flows.filter((flow) => flow.t > until - DAY).map((flow, i) => <rect key={i} x={x((flow.t - until + DAY) / DAY) - 1.5} y="15" width="3" height="24" rx="1.5" fill="#5e666e" />)}
        {Array.from({ length: count }, (_, i) => (
          <rect key={i} className="glide" y="11" width="3.5" height="32" rx="1.7" fill="#c9200f" style={{ transform: `translateX(${part ? x((part * (i + 1)) / (count + 0.35)) : 12 + i * 5}px)` }} />
        ))}
        {count > 0 && <text x="8" y="66">{payer}</text>}
        <text x={width - 8} y="66" textAnchor="end">Grey: other people's transfers</text>
      </svg>
    </div>
  );
}
