import { useMemo, useState } from "react";
import { lookalikes, matches } from "../lib/analyze.ts";
import { date, gap, money, time } from "../lib/format.ts";
import { explorer } from "../lib/run.ts";
import type { Flow } from "../lib/sqd.ts";
import type { Freshness, Pool } from "../useFlows.ts";
import { Rise, Swap } from "./motion.tsx";
import { useWidth } from "./useWidth.ts";

const DAY = 86400;
const HEIGHT = 150;
const FRESHNESS: Record<Freshness, string> = {
  loading: "", "topping-up": "Reading newer blocks", current: "Up to date", snapshot: "Saved copy, the archive did not answer in time",
};

type Pair = { out: Flow; deposit: Flow; wait: number };

function Timeline({ flows, pairs, chosen, pool, onChoose }: { flows: Flow[]; pairs: Pair[]; chosen: Pair; pool: Pool; onChoose: (pair: Pair) => void }) {
  const [box, width] = useWidth<HTMLDivElement>(1100);
  const narrow = width < 600, left = narrow ? 0 : 74, span = Math.max(1, pool.toTime - pool.fromTime);
  const x = (t: number) => left + 6 + ((width - left - 12) * (t - pool.fromTime)) / span;
  const every = narrow ? 7 : 2, first = Math.ceil(pool.fromTime / DAY) * DAY;
  const days = Array.from({ length: Math.floor((pool.toTime - first) / (every * DAY)) + 1 }, (_, i) => first + i * every * DAY).filter((t) => x(t) < width - 36);
  return (
    <div className="line" ref={box}>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={`Every deposit and payout in this period, with ${pairs.length} pairs joined`}>
        {!narrow && <><text x="0" y="29">Paid in</text><text x="0" y="115">Paid out</text></>}
        {flows.map((flow, i) => <rect key={i} x={x(flow.t) - 1} y={flow.dir === "in" ? 16 : 102} width="2" height="16" rx="1" fill="#767e87" />)}
        {pairs.map((pair, i) => {
          const on = pair === chosen, path = `M${x(pair.deposit.t)} 32L${x(pair.out.t)} 102`;
          return (
            <g key={i} className="join" onClick={() => onChoose(pair)}>
              <path d={path} stroke={on ? "#fff" : "#8d959e"} strokeWidth={on ? 3 : 1.3} />
              <path d={path} stroke="transparent" strokeWidth="14" />
            </g>
          );
        })}
        <rect x={x(chosen.deposit.t) - 1.5} y="10" width="3" height="24" rx="1.5" fill="#fff" />
        <rect x={x(chosen.out.t) - 1.5} y="100" width="3" height="24" rx="1.5" fill="#fff" />
        {days.map((t) => <text key={t} x={x(t)} y="148">{date(t)}</text>)}
      </svg>
    </div>
  );
}

const short = (hash: string) => `${hash.slice(0, 8)}…${hash.slice(-6)}`;

function Side({ title, flow }: { title: string; flow: Flow }) {
  return (
    <div>
      <span>{title}</span>
      <strong>{money(flow.amount)}</strong>
      <small>{flow.token}, {date(flow.t)}, {time(flow.t)} UTC</small>
      <a href={explorer(flow.tx)} target="_blank" rel="noreferrer">{short(flow.tx)}</a>
    </div>
  );
}

function likeness({ out, deposit }: Pair) {
  if (out.amount === deposit.amount) return "The same amount to the last digit";
  const apart = money(Math.abs(deposit.amount - out.amount));
  return apart === "0" ? "Almost the same amount" : `${apart} apart, a gap that a fee could explain`;
}

function company(others: number, days: number) {
  if (!others) return `No other payout in ${days} days was this size`;
  return `${others} other payout${others === 1 ? " was" : "s were"} this size in ${days} days`;
}

export function Pairs({ flows, pool, freshness }: { flows: Flow[]; pool: Pool; freshness: Freshness }) {
  const pairs = useMemo<Pair[]>(
    () => [...matches(flows)].map(([out, deposit]) => ({ out, deposit, wait: out.t - deposit.t })).sort((a, b) => a.wait - b.wait),
    [flows],
  );
  const [picked, setPicked] = useState<Flow | null>(null);
  const chosen = pairs.find((pair) => pair.out === picked) ?? pairs.find((pair) => pair.out.amount > 10) ?? pairs[0];
  const payouts = flows.filter((flow) => flow.dir === "out").length, days = Math.round((pool.toTime - pool.fromTime) / DAY);
  const choose = (pair: Pair) => setPicked(pair.out);

  return (
    <section id="pairs" className="pairs">
      <div className="wrap">
        <Rise className="pairs-head">
          <h2>{pairs.length} of {payouts} payouts pointed back to a deposit</h2>
          <p>Each one had a deposit of the same size less than a day before it. That does not prove they belong together, but it is the first guess anyone would make</p>
        </Rise>
        {chosen && (
          <Rise className="board">
            <Timeline flows={flows} pairs={pairs} chosen={chosen} pool={pool} onChoose={choose} />
            <div className="two">
              <div className="pair-list" role="group" aria-label="Pairs, shortest wait first" data-lenis-prevent>
                {pairs.map((pair, i) => (
                  <button key={i} type="button" aria-pressed={pair === chosen} onClick={() => choose(pair)}><b>{money(pair.out.amount)}</b><span>{gap(pair.wait)}</span></button>
                ))}
              </div>
              <div className="pair-view" aria-live="polite">
                <Swap id={`${chosen.out.tx}-${chosen.out.amount}`}>
                  <div className="pair"><Side title="Someone paid in" flow={chosen.deposit} /><span className="wait">{gap(chosen.wait)}</span><Side title="Someone was paid" flow={chosen.out} /></div>
                  <p>{likeness(chosen)}. {company(lookalikes(flows, "USDT", "out", chosen.out.amount) - 1, days)}</p>
                </Swap>
              </div>
            </div>
          </Rise>
        )}
        <p className="source">Hinkal's USDT pool on BNB Chain, {date(pool.fromTime)} to {date(pool.toTime)}, read from the SQD public archive. We do not store addresses. {FRESHNESS[freshness]}</p>
      </div>
    </section>
  );
}
