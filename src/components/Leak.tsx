import { AnimatePresence, motion } from "motion/react";
import { date, gap, money, time } from "../lib/format.ts";
import type { Flow } from "../lib/sqd.ts";
import type { Freshness, Pool } from "../useFlows.ts";
import { REVEAL } from "./reveal.ts";

const FRESHNESS: Record<Freshness, string> = {
  loading: "",
  "topping-up": "Reading newer blocks.",
  current: "Up to date.",
  snapshot: "Saved copy, the archive did not answer in time.",
};

export type Pair = { out: Flow; deposit: Flow; wait: number };
type Props = { pair: Pair | undefined; matched: number; payouts: number; days: number; pool: Pool | null; freshness: Freshness; onNext: () => void };

export function Leak({ pair, matched, payouts, days, pool, freshness, onNext }: Props) {
  return (
    <section id="cabin" data-stage className="panel">
      <div className="text" data-rise>
        <h2>How an amount gives you away</h2>
        <p>One wallet pays an odd sum into the pool. Soon after, the pool pays out the same sum. Anyone can guess they belong together.</p>
        {pair && (
          <div>
            <AnimatePresence mode="wait">
              <motion.dl key={pair.out.t} className="pair" {...REVEAL}>
                <div><dt>Paid in</dt><dd>{money(pair.deposit.amount)} <small>{pair.deposit.token}, {date(pair.deposit.t)} {time(pair.deposit.t)} UTC</small></dd></div>
                <div><dt>Paid out {gap(pair.wait)}</dt><dd>{money(pair.out.amount)} <small>{pair.out.token}, {date(pair.out.t)} {time(pair.out.t)} UTC</small></dd></div>
              </motion.dl>
            </AnimatePresence>
            <button type="button" className="board" onClick={onNext}>Show another real pair</button>
          </div>
        )}
        {payouts > 0 && <p className="tally"><b>{matched}</b> of {payouts} payouts in {days} days match a deposit of the same size made up to a day before</p>}
        {pool && <p className="source">Pool data {date(pool.fromTime)} to {date(pool.toTime)}. {FRESHNESS[freshness]}</p>}
      </div>
    </section>
  );
}
