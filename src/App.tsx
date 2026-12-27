import { MotionConfig } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Account } from "./components/Account.tsx";
import type { Source } from "./components/Arrival.tsx";
import { Mark } from "./components/Mark.tsx";
import { Plan, type Row } from "./components/Plan.tsx";
import type { Mode } from "./components/Share.tsx";
import { report, split, trafficPer } from "./lib/analyze.ts";
import { readPlan, type Plan as PlanData } from "./lib/plan.ts";
import type { Token } from "./lib/sqd.ts";
import { flowsOf, useFlows } from "./useFlows.ts";
import { useWallet } from "./useWallet.ts";

const ASK = "#ask";

const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const rowsOf = (plan: PlanData) => plan.payments.map(({ address, amount }) => row(String(amount), address));
const addressesOf = (plan: PlanData) => [...new Set(plan.payments.map(({ address }) => address).filter(Boolean))];

export function App() {
  const { pool, error } = useFlows();
  const [arrived] = useState(() => readPlan(location.hash));
  const given = arrived === "damaged" ? null : arrived;
  const [token, setToken] = useState<Token>(given?.token ?? "USDT");
  const [rows, setRows] = useState<Row[]>(() => (given ? rowsOf(given) : [row("137.42")]));
  const [windowSeconds, setWindowSeconds] = useState(given?.windowSeconds ?? 0);
  const [mode, setMode] = useState<Mode>(() => (location.hash === ASK ? "ask" : "pay"));
  const [source, setSource] = useState<Source | null>(arrived && (arrived === "damaged" ? "damaged" : "link"));
  // Addresses nobody typed here. Each needs the payer's tick before a wallet can open.
  const [linked, setLinked] = useState<string[]>(() => (given ? addressesOf(given) : []));
  const [checked, setChecked] = useState<string[]>([]);
  const wallet = useWallet(token);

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
    // The address means someone else in the other mode, so it must not carry over.
    setRows((all) => all.map((r) => ({ ...r, address: "" })));
    setSource(null);
    setMode(next);
  }, []);
  useEffect(() => {
    const follow = () => {
      const plan = readPlan(location.hash);
      if (plan) open(plan, "link");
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
          flows={flows} until={pool?.toTime ?? 0} token={token} rows={rows} payments={payments} result={result} windowSeconds={windowSeconds} known={pool !== null} error={error}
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
