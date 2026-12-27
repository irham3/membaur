import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Account } from "./components/Account.tsx";
import type { Source } from "./components/Arrival.tsx";
import { Mark } from "./components/Mark.tsx";
import { Plan, type Row } from "./components/Plan.tsx";
import type { Mode } from "./components/Share.tsx";
import { report, split, trafficPer } from "./lib/analyze.ts";
import { loadDraft, saveDraft } from "./lib/draft.ts";
import { readPlan, type Plan as PlanData } from "./lib/plan.ts";
import type { Token } from "./lib/sqd.ts";
import { flowsOf, useFlows } from "./useFlows.ts";
import { useWallet } from "./useWallet.ts";

const ASK = "#ask";

/** Once read, a plan leaves the address bar, which would go on naming amounts that are no longer on screen. */
const dropLink = () => history.replaceState(null, "", location.pathname);

const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const rowsOf = (plan: PlanData) => plan.payments.map(({ address, amount }) => row(String(amount), address));
const addressesOf = (plan: PlanData) => [...new Set(plan.payments.map(({ address }) => address).filter(Boolean))];

/** What the form starts with: the link that was opened, else what this tab last held, else nothing. */
function firstForm() {
  const arrived = readPlan(location.hash), asked = location.hash === ASK, draft = loadDraft();
  if (draft && !arrived && (!asked || draft.mode === "ask")) return { ...draft, rows: draft.rows.map(({ amount, address }) => row(amount, address)) };
  if (arrived && arrived !== "damaged") {
    return { mode: "pay" as Mode, token: arrived.token, windowSeconds: arrived.windowSeconds, rows: rowsOf(arrived), linked: addressesOf(arrived), source: "link" as Source };
  }
  return { mode: (asked ? "ask" : "pay") as Mode, token: "USDT" as Token, windowSeconds: 0, rows: [row("")], linked: [], source: arrived };
}

export function App() {
  const { pool, freshness, error } = useFlows();
  const [first] = useState(firstForm);
  const [token, setToken] = useState<Token>(first.token);
  const [rows, setRows] = useState<Row[]>(first.rows);
  const [windowSeconds, setWindowSeconds] = useState(first.windowSeconds);
  const [mode, setMode] = useState<Mode>(first.mode);
  const [source, setSource] = useState<Source | null>(first.source);
  // Addresses nobody typed here. Each needs the payer's tick before a wallet can open.
  const [linked, setLinked] = useState<string[]>(first.linked);
  // The other view's form, so looking at "Get paid" does not lose a payment.
  const [parked, setParked] = useState(() => ({ rows: [row("")], windowSeconds: 0 }));
  const [checked, setChecked] = useState<string[]>([]);
  const wallet = useWallet(token);

  useEffect(() => {
    saveDraft({ mode, token, windowSeconds, rows: rows.map(({ address, amount }) => ({ address, amount })), linked, source });
  }, [mode, token, windowSeconds, rows, linked, source]);

  const flows = useMemo(() => flowsOf(pool, token), [pool, token]);
  const payments = useMemo(() => rows.map((r) => ({ address: r.address.trim(), amount: Number(r.amount) })).filter((r) => r.amount > 0), [rows]);
  const result = useMemo(() => report(flows, token, payments.map((payment) => payment.amount)), [flows, token, payments]);
  const span = pool ? pool.toTime - pool.fromTime : 0;

  const open = useCallback((plan: PlanData | "damaged", from: Source) => {
    setSource(plan === "damaged" ? "damaged" : from);
    setChecked([]);
    setMode("pay");
    scrollTo(0, 0);
    if (plan === "damaged") return;
    setToken(plan.token);
    setWindowSeconds(plan.windowSeconds);
    setRows(rowsOf(plan));
    setLinked(addressesOf(plan));
  }, []);
  const show = useCallback((next: Mode) => {
    if (next === mode) return;
    setParked({ rows, windowSeconds });
    setRows(parked.rows);
    setWindowSeconds(parked.windowSeconds);
    setSource((from) => (from === "damaged" ? null : from));
    setMode(next);
  }, [mode, rows, windowSeconds, parked]);
  useEffect(() => {
    if (readPlan(location.hash)) dropLink();
  }, []);
  useEffect(() => {
    const follow = () => {
      const plan = readPlan(location.hash);
      if (plan) {
        dropLink();
        open(plan, "link");
      }
      else if (location.hash === ASK) show("ask");
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, [open, show]);

  const changeMode = (next: Mode) => {
    // A reload keeps the view, and does not bring back a link that was left behind.
    history.replaceState(null, "", next === "ask" ? ASK : location.pathname);
    show(next);
  };
  const update = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const breakUp = (target: Row) =>
    setRows((all) => all.flatMap((r) => (r.id === target.id ? split(flows, token, Number(r.amount)).map((a) => row(String(a), r.address)) : r)));
  const trial = (amount: string) => {
    setWindowSeconds(0);
    setRows((all) => [{ ...(all[0] ?? row(amount)), amount }]);
  };

  return (
    <MotionConfig reducedMotion="user">
      <header className="top tool">
        <a href="./" className="brand"><Mark />Membaur</a>
        <nav aria-label="Main"><a href="docs.html">Docs</a></nav>
        {wallet.address && <Account address={wallet.address} onChain={wallet.onChain} funds={wallet.funds} token={token} onDisconnect={wallet.disconnect} />}
      </header>
      <main>
        <Plan
          flows={flows} until={pool?.toTime ?? 0} freshness={freshness} token={token} rows={rows} payments={payments} result={result} windowSeconds={windowSeconds} known={pool !== null} error={error}
          mode={mode} source={source} linked={linked} checked={checked} wallet={wallet} onMode={changeMode} onOpenSaved={(plan) => open(plan, "saved")}
          onCheck={(address, on) => setChecked((all) => (on ? [...all, address] : all.filter((other) => other !== address)))}
          traffic={trafficPer(flows, token, windowSeconds, span)}
          onToken={setToken} onWindow={setWindowSeconds} onRow={update} onSplit={breakUp}
          onRemove={(id) => setRows((all) => all.filter((r) => r.id !== id))} onAdd={() => setRows((all) => [...all, row("")])} onTrial={trial}
        />
      </main>
    </MotionConfig>
  );
}
