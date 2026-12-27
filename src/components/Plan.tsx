import { Boot, Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { isAddress } from "viem";
import type { Report } from "../lib/analyze.ts";
import { cleanAmount, money } from "../lib/format.ts";
import { looksLikeAddress, WINDOWS, type Plan as PlanData } from "../lib/plan.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import { isNobody } from "../lib/wallet.ts";
import type { WalletState } from "../useWallet.ts";
import { Arrival, type Source } from "./Arrival.tsx";
import { AmountChart, DayChart } from "./charts.tsx";
import { Connect } from "./Connect.tsx";
import { Segmented, TOKEN_OPTIONS } from "./Segmented.tsx";
import SendPanel from "./SendPanel.tsx";
import Share, { type Mode } from "./Share.tsx";

export type Row = { id: string; address: string; amount: string };

const MODES = [{ value: "pay", label: "Pay someone" }, { value: "ask", label: "Get paid" }] as const;
const MAX_BOOTS = 4;

type Props = {
  flows: Flow[]; until: number; token: Token; rows: Row[]; payments: PlanData["payments"]; result: Report; windowSeconds: number; traffic: number; known: boolean; error: string | null;
  wallet: WalletState; mode: Mode; source: Source | null; checked: string[]; linked: string[];
  onMode: (mode: Mode) => void; onCheck: (address: string, on: boolean) => void; onOpenSaved: (plan: PlanData) => void;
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

function Company({ amount, count, known, lost }: { amount: number; count: number; known: boolean; lost: boolean }) {
  if (!(amount > 0) || !known) return <p className="same">{known ? "No amount" : lost ? "Not loaded" : "Reading"}</p>;
  return (
    <p className="same" aria-live="polite">
      {Array.from({ length: Math.min(count, MAX_BOOTS) }, (_, i) => <Boot key={i} weight="fill" size={15} aria-hidden />)}
      <span><span className="long">Past payouts this size: </span>{count || "None"}</span>
    </p>
  );
}

function Address({ value, label, onChange }: { value: string; label: string; onChange: (value: string) => void }) {
  const [left, setLeft] = useState(false);
  const text = value.trim(), hint = `${label.replaceAll(" ", "-")}-hint`;
  const problem = !text ? null
    : !looksLikeAddress(text) ? "Not a full address. It starts with 0x and has 42 characters"
    : !isAddress(text) ? "This address has a typo. Copy it again"
    : isNobody(text) ? "This is a contract or an empty address. Money sent there is lost" : null;
  // Half a pasted address is no mistake yet while the field is in use.
  const wrong = problem !== null && (left || looksLikeAddress(text));
  return (
    <>
      <input
        aria-label={label} aria-invalid={wrong} aria-describedby={wrong ? hint : undefined} value={value} placeholder="0x…" spellCheck={false} autoComplete="off"
        onBlur={() => setLeft(true)} onChange={(event) => onChange(event.target.value)}
      />
      {wrong && <small id={hint} className="wrong" role="status">{problem}</small>}
    </>
  );
}

export function Plan({ flows, until, token, rows, payments, result, windowSeconds, traffic, known, error, wallet, mode, source, checked, linked, onMode, onCheck, onOpenSaved, onToken, onWindow, onRow, onSplit, onRemove, onAdd, onTrial }: Props) {
  const payouts = flows.filter((flow) => flow.dir === "out");
  const who = mode === "ask" ? "Your address" : "Who you pay";
  const waiting = [...new Set(payments.map((payment) => payment.address))].filter((address) => linked.includes(address));
  const plan = { token, windowSeconds, payments: rows.map((row) => ({ address: row.address.trim(), amount: Number(row.amount) || 0 })) };
  const unconfirmed = waiting.some((address) => !checked.includes(address));
  const share = <Share plan={plan} mode={mode} onOpenSaved={onOpenSaved} />;
  return (
    <section id="plan" className="plan">
      <div className="wrap">
        <div className="plan-head">
          <h1>{mode === "ask" ? "Get paid" : "Pay someone"}</h1>
          <Segmented className="seg mode" label="What do you want to do" value={mode} options={MODES} onChange={onMode} />
        </div>
        <div className="win">
          {source && (source !== "link" || waiting.length > 0) && <Arrival source={source} addresses={waiting} checked={checked} onCheck={onCheck} />}
          <div className="work">
            <div className="rows">
              <div className="rows-head"><h3>{mode === "ask" ? "What you ask for" : "What you pay"}</h3><Segmented label="Token" value={token} options={TOKEN_OPTIONS} onChange={onToken} /></div>
              <div className="row-names" aria-hidden="true"><span>Amount</span><span>{who}</span><span>Past payouts</span></div>
              <ul>
                <AnimatePresence initial={false}>
                  {rows.map((row, i) => {
                    const amount = Number(row.amount), which = rows.length > 1 ? ` ${i + 1}` : "";
                    return (
                      <motion.li key={row.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28 }}>
                        <div className="row">
                          <input className="sum-in" inputMode="decimal" aria-label={`Amount${which}`} value={row.amount} onChange={(event) => onRow(row.id, { amount: cleanAmount(event.target.value) })} />
                          <Address label={`${who}${which}`} value={row.address} onChange={(address) => onRow(row.id, { address })} />
                          <Company amount={amount} known={known} lost={error !== null} count={result.pieces.find((piece) => piece.amount === amount)?.count ?? 0} />
                          <button type="button" className="mini" aria-label={`Split payment${which}`} onClick={() => onSplit(row)} disabled={!known || !(amount >= 2)}>Split</button>
                          {rows.length > 1 && <button type="button" className="mini bare" aria-label={`Remove payment ${i + 1}`} onClick={() => onRemove(row.id)}><X weight="bold" size={16} aria-hidden /></button>}
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
              <button type="button" className="add" onClick={onAdd}><Plus weight="bold" size={16} aria-hidden /> Add a payment</button>
              {known && result.total > 0 && <div className="total" aria-live="polite"><b>{money(result.total)} {token} {mode === "ask" ? "in total" : "goes in"}</b>{mode === "pay" && <p>{depositLine(result)}</p>}</div>}
            </div>
            {mode === "ask" ? share : wallet.address
              ? <SendPanel
                  key={wallet.address} address={wallet.address} onChain={wallet.onChain} funds={wallet.funds} onRefresh={wallet.refresh}
                  token={token} rows={payments} complete={payments.length === rows.length} windowSeconds={windowSeconds} unconfirmed={unconfirmed} onTrial={onTrial}
                />
              : <Connect present={wallet.present} unconfirmed={unconfirmed} token={token} onConnect={wallet.connect} onTrial={onTrial} />}
          </div>
          <div className="charts">
            <h3>{error ? `${error.replace(/\.$/, "")}. Reload to try again` : known ? `${payouts.length} past ${token} payouts, by amount` : "Reading past payouts"}</h3>
            <AmountChart payouts={payouts} amounts={result.pieces.map((piece) => piece.amount)} />
            <div className="when"><h3>Pay out</h3><Segmented className="seg wide" label="Pay out" value={windowSeconds} options={WINDOWS} onChange={onWindow} /></div>
            <DayChart flows={flows} until={until} seconds={windowSeconds} pieces={result.pieces.length} />
            <p className="traffic" aria-live="polite">{known && trafficLine(windowSeconds, traffic)}</p>
          </div>
          {mode === "pay" && share}
        </div>
      </div>
    </section>
  );
}
