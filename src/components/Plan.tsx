import { Boot, Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense } from "react";
import type { Report } from "../lib/analyze.ts";
import { cleanAmount, money } from "../lib/format.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import { AmountChart, DayChart } from "./charts.tsx";
import { Rise } from "./motion.tsx";
import { Segmented, TOKEN_OPTIONS } from "./Segmented.tsx";

// The wallet and signing code is only needed once someone gets this far.
const SendPanel = lazy(() => import("./SendPanel.tsx"));

export type Row = { id: string; address: string; amount: string };

const WINDOWS = [{ value: 0, label: "Right away" }, { value: 3600, label: "1 hour" }, { value: 21600, label: "6 hours" }, { value: 86400, label: "1 day" }];
const MAX_BOOTS = 4;

type Props = {
  flows: Flow[]; until: number; token: Token; rows: Row[]; payments: { address: string; amount: number }[]; result: Report; windowSeconds: number; traffic: number; known: boolean;
  onToken: (token: Token) => void; onWindow: (seconds: number) => void; onRow: (id: string, patch: Partial<Row>) => void;
  onSplit: (row: Row) => void; onRemove: (id: string) => void; onAdd: () => void; onTrial: (amount: string) => void;
};

function trafficLine(seconds: number, traffic: number) {
  const count = Math.round(traffic);
  if (!seconds) return "Deposit and payout land seconds apart, so timing links them";
  if (!count) return "On average, less than one other transfer crosses the pool in that time";
  return `On average, ${count} other transfer${count === 1 ? " crosses" : "s cross"} the pool in that time`;
}

function depositLine({ depositLookalikes: count, pieces }: Report) {
  const seen = !count ? "No past deposit was that size, and it stays public" : `${count} past deposit${count === 1 ? " was" : "s were"} that size, and yours stays public`;
  return pieces.length > 1 ? `${seen}. The pieces still add up to it, so other people's payments matter` : seen;
}

function Company({ amount, count, known }: { amount: number; count: number; known: boolean }) {
  if (!(amount > 0) || !known) return <p className="same">{known ? "No amount" : "Reading"}</p>;
  return (
    <p className="same" aria-live="polite">
      {Array.from({ length: Math.min(count, MAX_BOOTS) }, (_, i) => <Boot key={i} weight="fill" size={15} aria-hidden />)}
      <span><span className="long">Past payouts this size: </span>{count || "None"}</span>
    </p>
  );
}

export function Plan({ flows, until, token, rows, payments, result, windowSeconds, traffic, known, onToken, onWindow, onRow, onSplit, onRemove, onAdd, onTrial }: Props) {
  const payouts = flows.filter((flow) => flow.dir === "out");
  return (
    <section id="plan" className="plan">
      <div className="wrap">
        <Rise>
          <h2>Plan a payment that has company</h2>
          <p className="intro">Change an amount, split it or give it more time. The marks move against real payouts from the same pool</p>
        </Rise>
        <Rise className="win">
          <div className="rows">
            <div className="rows-head"><h3>Your payments</h3><Segmented label="Token" value={token} options={TOKEN_OPTIONS} onChange={onToken} /></div>
            <div className="row-names" aria-hidden="true"><span>Amount</span><span>Who you pay</span><span>Past payouts</span></div>
            <ul>
              <AnimatePresence initial={false}>
                {rows.map((row, i) => {
                  const amount = Number(row.amount), which = rows.length > 1 ? ` ${i + 1}` : "";
                  return (
                    <motion.li key={row.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28 }}>
                      <div className="row">
                        <input className="sum-in" inputMode="decimal" aria-label={`Amount${which}`} value={row.amount} onChange={(event) => onRow(row.id, { amount: cleanAmount(event.target.value) })} />
                        <input aria-label={`Who you pay${which}`} value={row.address} placeholder="0x…" spellCheck={false} autoComplete="off" onChange={(event) => onRow(row.id, { address: event.target.value })} />
                        <Company amount={amount} known={known} count={result.pieces.find((piece) => piece.amount === amount)?.count ?? 0} />
                        <button type="button" className="mini" aria-label={`Split payment${which}`} onClick={() => onSplit(row)} disabled={!known || !(amount >= 2)}>Split</button>
                        {rows.length > 1 && <button type="button" className="mini bare" aria-label={`Remove payment ${i + 1}`} onClick={() => onRemove(row.id)}><X weight="bold" size={16} aria-hidden /></button>}
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            <button type="button" className="add" onClick={onAdd}><Plus weight="bold" size={16} aria-hidden /> Add a payment</button>
            {known && result.total > 0 && <div className="total" aria-live="polite"><b>{money(result.total)} {token} goes in</b><p>{depositLine(result)}</p></div>}
          </div>
          <div className="charts">
            <h3>{payouts.length} past {token} payouts, by amount</h3>
            <AmountChart payouts={payouts} amounts={result.pieces.map((piece) => piece.amount)} />
            <div className="when"><h3>Pay out</h3><Segmented className="seg wide" label="Pay out" value={windowSeconds} options={WINDOWS} onChange={onWindow} /></div>
            <DayChart flows={flows} until={until} seconds={windowSeconds} pieces={result.pieces.length} />
            <p className="traffic" aria-live="polite">{known && trafficLine(windowSeconds, traffic)}</p>
          </div>
          <Suspense fallback={<p className="send">Loading the send form</p>}>
            <SendPanel token={token} rows={payments} windowSeconds={windowSeconds} onTrial={onTrial} />
          </Suspense>
        </Rise>
      </div>
    </section>
  );
}
