import { Plus, X } from "@phosphor-icons/react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { isAddress } from "viem";
import type { Report } from "../lib/analyze.ts";
import { cleanAmount, money } from "../lib/format.ts";
import { looksLikeAddress, WINDOWS, type Plan as PlanData } from "../lib/plan.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import { isNobody } from "../lib/wallet.ts";
import { answer, freshLine } from "../lib/words.ts";
import type { Freshness } from "../useFlows.ts";
import type { WalletState } from "../useWallet.ts";
import { Arrival, type Source } from "./Arrival.tsx";
import { AmountChart, DayChart } from "./charts.tsx";
import { Connect } from "./Connect.tsx";
import { Segmented, TOKEN_OPTIONS } from "./Segmented.tsx";
import SendPanel, { type Standing } from "./SendPanel.tsx";
import Share, { type Mode } from "./Share.tsx";

export type Row = { id: string; address: string; amount: string };

const MODES = [{ value: "pay", label: "Pay someone" }, { value: "ask", label: "Get paid" }] as const;

type Props = {
  flows: Flow[]; until: number; freshness: Freshness; token: Token; rows: Row[]; payments: PlanData["payments"]; result: Report; windowSeconds: number; traffic: number; known: boolean; error: string | null;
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

function depositLine({ depositLookalikes: count, pieces, total }: Report, token: Token) {
  const sum = `${money(total)} ${token}`, seen = `Everyone can see ${sum} leave your wallet for the pool, plus Hinkal's fee, which the quote shows. Going in, ${count || "no"} other deposit${count === 1 ? " was" : "s were"} that size`;
  return pieces.length > 1 ? `${seen}. Someone can still add the pieces up, which gets harder when others pay in between` : seen;
}

type Progress = { mode: Mode; amounts: boolean; addresses: boolean; unconfirmed: boolean; wallet: WalletState; standing: Standing | null };

/** The one thing to do now, in the order the form needs it. */
const AFTER: Record<Standing, string | null> = {
  open: "Your last order is not finished. Check it below before you pay again", failed: "Your last order failed. The steps to get the money back are below",
  paid: "Your last payment arrived. A new quote below pays again", returned: "The money of your last order was sent back to your wallet", "never-sent": null,
};

function nextStep({ mode, amounts, addresses, unconfirmed, wallet, standing }: Progress) {
  const after = mode === "pay" && wallet.address && standing ? AFTER[standing] : null;
  if (after) return after;
  if (!amounts) return mode === "ask" ? "Start with the amount you want to receive" : "Start with the amount you want to pay";
  if (!addresses) return mode === "ask" ? "Next, paste your own address, so the money reaches you" : "Next, paste the address of the person you pay";
  if (mode === "ask") return "Ready. Copy the link and send it to the person who pays you";
  if (unconfirmed) return "Next, check the address with the person you pay, then tick it";
  if (wallet.address) return "Ready to send. The steps are below, and each asks you first";
  return wallet.present ? "Next, connect your wallet to get a quote" : "Your plan is ready. Copy its link and open it in your wallet app";
}

function Company({ amount, count, known, lost }: { amount: number; count: number; known: boolean; lost: boolean }) {
  if (!(amount > 0) || !known) return <p className="same">{known ? "No amount" : lost ? "Not loaded" : "Reading"}</p>;
  return (
    <p className="same" aria-live="polite">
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
        title={value} aria-label={label} aria-invalid={wrong} aria-describedby={wrong ? hint : undefined} value={value} placeholder="0x…" spellCheck={false} autoComplete="off"
        onBlur={() => setLeft(true)} onChange={(event) => onChange(event.target.value)}
      />
      {wrong && <small id={hint} className="wrong" role="status">{problem}</small>}
    </>
  );
}

export function Plan({ flows, until, freshness, token, rows, payments, result, windowSeconds, traffic, known, error, wallet, mode, source, checked, linked, onMode, onCheck, onOpenSaved, onToken, onWindow, onRow, onSplit, onRemove, onAdd, onTrial }: Props) {
  const [standing, setStanding] = useState<Standing | null>(null);
  const payouts = flows.filter((flow) => flow.dir === "out");
  const who = mode === "ask" ? "Your address" : "Who you pay";
  const waiting = [...new Set(payments.map((payment) => payment.address))].filter((address) => linked.includes(address));
  const plan = { token, windowSeconds, payments: rows.map((row) => ({ address: row.address.trim(), amount: Number(row.amount) || 0 })) };
  const unconfirmed = waiting.some((address) => !checked.includes(address));
  const amounts = plan.payments.every((payment) => payment.amount > 0), addresses = plan.payments.every((payment) => isAddress(payment.address) && !isNobody(payment.address));
  const ready = amounts && addresses;
  const when = mode === "ask" ? "When you get paid" : "When they get paid";
  const typed = [...new Set(rows.map((row) => row.address.trim()).filter(Boolean))], [only = ""] = typed;
  const shareable = rows.length > 1 && typed.length === 1 && isAddress(only) && rows.some((row) => !row.address.trim());
  const verdict = answer(result, payouts.length);
  const share = <Share plan={plan} mode={mode} main={mode === "ask" || (ready && !wallet.present && !wallet.address)} onOpenSaved={onOpenSaved} />;
  return (
    <section id="plan" className="plan">
      <div className="wrap">
        <div className="plan-head">
          <h1>{mode === "ask" ? "Get paid" : "Pay someone"}</h1>
          <Segmented className="seg mode" label="What do you want to do" value={mode} options={MODES} onChange={onMode} />
        </div>
        <p className="next" aria-live="polite">{nextStep({ mode, amounts, addresses, unconfirmed, wallet, standing })}</p>
        <div className="win">
          {mode === "pay" && source && (source !== "link" || waiting.length > 0) && <Arrival source={source} addresses={waiting} checked={checked} onCheck={onCheck} />}
          <div className="work">
            <div className="rows">
              <div className="rows-head"><h2 className="sub">{mode === "ask" ? "What you ask for" : "What you pay"}</h2><Segmented label="Token" value={token} options={TOKEN_OPTIONS} onChange={onToken} /></div>
              <div className="row-names" aria-hidden="true"><span>Amount</span><span>{who}</span><span>Past payouts</span></div>
              <ul key={mode}>
                <AnimatePresence initial={false}>
                  {rows.map((row, i) => {
                    const amount = Number(row.amount), which = rows.length > 1 ? ` ${i + 1}` : "";
                    return (
                      <motion.li key={row.id} initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.28 }}>
                        <div className="row">
                          <input className="sum-in" inputMode="decimal" aria-label={`Amount${which}`} placeholder="0.00" value={row.amount} onChange={(event) => onRow(row.id, { amount: cleanAmount(event.target.value) })} />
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
              <div className="adds">
                <button type="button" className="add" onClick={onAdd}><Plus weight="bold" size={16} aria-hidden /> Add a payment</button>
                {shareable && <button type="button" className="add fill" onClick={() => rows.forEach((row) => onRow(row.id, { address: only }))}>Use {only.slice(0, 6)}…{only.slice(-4)} for every payment</button>}
              </div>
              {known && result.total > 0 && <div className="total" aria-live="polite">{mode === "ask" ? <><b>{money(result.total)} {token} in total</b><p>{verdict.reason}</p></> : <><b>{verdict.title}</b><p>{verdict.reason}</p></>}{mode === "pay" && <p>{depositLine(result, token)}</p>}</div>}
            </div>
            {mode === "ask" ? share : wallet.address
              ? <SendPanel
                  key={wallet.address} address={wallet.address} onChain={wallet.onChain} funds={wallet.funds} onRefresh={wallet.refresh}
                  token={token} rows={payments} complete={payments.length === rows.length} windowSeconds={windowSeconds} unconfirmed={unconfirmed} onTrial={onTrial} onStanding={setStanding}
                />
              : <Connect ready={ready} present={wallet.present} unconfirmed={unconfirmed} token={token} empty={!payments.length} onConnect={wallet.connect} onTrial={onTrial} />}
          </div>
          <div className="charts">
            <h2 className="sub">{error ? `${error.replace(/\.$/, "")}. Reload to try again` : known ? `${payouts.length} past ${token} payouts, by amount` : "Reading past payouts"}</h2>
            <AmountChart payouts={payouts} amounts={result.pieces.map((piece) => piece.amount)} />
            <div className="when"><h2 className="sub">{when}</h2><Segmented className="seg wide" label={when} value={windowSeconds} options={WINDOWS} onChange={onWindow} /></div>
            <DayChart flows={flows} until={until} seconds={windowSeconds} pieces={result.pieces.length} payer={mode === "ask" ? "They pay in" : "You pay in"} />
            <p className="traffic" aria-live="polite">{known && result.total > 0 && trafficLine(windowSeconds, traffic)}</p>
            {known && <p className="fresh">Hinkal's pool on BNB Chain. {freshLine(until, freshness)}</p>}
          </div>
          {mode === "pay" && share}
        </div>
      </div>
    </section>
  );
}
