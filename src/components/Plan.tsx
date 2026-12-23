import { ArrowsSplit, Boot, Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense } from "react";
import type { Report } from "../lib/analyze.ts";
import { cleanAmount, money } from "../lib/format.ts";
import type { Token } from "../lib/sqd.ts";
import { Picker } from "./Picker.tsx";

// The wallet and signing code is only needed once someone gets this far.
const SendPanel = lazy(() => import("./SendPanel.tsx"));

export type Row = { id: string; address: string; amount: string };

const TOKENS: { value: Token; label: string }[] = [{ value: "USDT", label: "USDT" }, { value: "USDC", label: "USDC" }];
const WINDOWS = [
  { value: "0", label: "Right away" },
  { value: "3600", label: "Within an hour" },
  { value: "21600", label: "Within 6 hours" },
  { value: "86400", label: "Within a day" },
];

type Props = {
  token: Token; rows: Row[]; payments: { address: string; amount: number }[]; result: Report; windowSeconds: number; traffic: number; known: boolean;
  onToken: (token: Token) => void; onWindow: (seconds: number) => void; onRow: (id: string, patch: Partial<Row>) => void;
  onSplit: (row: Row) => void; onRemove: (id: string) => void; onAdd: () => void; onTrial: (amount: string) => void;
};

export function Plan({ token, rows, payments, result, windowSeconds, traffic, known, onToken, onWindow, onRow, onSplit, onRemove, onAdd, onTrial }: Props) {
  return (
    <section id="plan" data-stage className="panel plan">
      <div className="text" data-rise>
        <h2>Set up your payment</h2>
        <div className="controls">
          <Picker label="Token" value={token} options={TOKENS} onChange={(value) => onToken(value as Token)} />
          <Picker label="Pay out" value={String(windowSeconds)} options={WINDOWS} onChange={(value) => onWindow(Number(value))} />
        </div>
        <ul className="pieces">
          <AnimatePresence initial={false}>
            {rows.map((row, i) => {
              const amount = Number(row.amount);
              const same = result.pieces.find((piece) => piece.amount === amount)?.count ?? 0;
              return (
                <motion.li key={row.id} layout initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }}>
                  <label className="amount">
                    <span>Amount</span>
                    <input inputMode="decimal" value={row.amount} onChange={(e) => onRow(row.id, { amount: cleanAmount(e.target.value) })} />
                  </label>
                  <label className="address">
                    <span>Who you pay</span>
                    <input value={row.address} placeholder="0x…" spellCheck={false} autoComplete="off" onChange={(e) => onRow(row.id, { address: e.target.value })} />
                  </label>
                  <p className="same" aria-live="polite">
                    {same > 0 && <span className="steps" aria-hidden="true">{Array.from({ length: Math.min(same, 8) }, (_, n) => <Boot key={n} weight="fill" size={17} />)}</span>}
                    {!(amount > 0) ? "Enter an amount" : !known ? "Reading past payouts" : same === 0 ? "No past payout was this size" : `${same} past ${same === 1 ? "payout was" : "payouts were"} this size`}
                  </p>
                  <button type="button" className="plain" onClick={() => onSplit(row)} disabled={!known || !(amount >= 2)}><ArrowsSplit weight="bold" size={18} aria-hidden /> Split</button>
                  {rows.length > 1 && <button type="button" className="plain" aria-label={`Remove payment ${i + 1}`} onClick={() => onRemove(row.id)}><X weight="bold" size={18} aria-hidden /></button>}
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
        <button type="button" className="plain add" onClick={onAdd}><Plus weight="bold" size={18} aria-hidden /> Add a payment</button>
        {known && result.total > 0 && (
          <p className="facts">
            Your deposit of <b>{money(result.total)}</b> {token} stays public, {result.depositLookalikes === 0 ? "and no past deposit is that size" : `like ${result.depositLookalikes} past deposits that size`}.{" "}
            {windowSeconds === 0 ? "Paid right away, deposit and payout sit seconds apart." : `About ${traffic < 1 ? "one or no" : Math.round(traffic)} other ${token} transfers cross the pool in that time.`}
            {result.pieces.length > 1 && " The pieces still add up to the deposit, so other people's traffic matters."}
          </p>
        )}
        <Suspense fallback={<p>Loading the send form</p>}>
          <SendPanel token={token} rows={payments} windowSeconds={windowSeconds} onTrial={onTrial} />
        </Suspense>
      </div>
    </section>
  );
}
