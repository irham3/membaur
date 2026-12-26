import { MotionConfig } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { End } from "./components/End.tsx";
import { Hero } from "./components/Hero.tsx";
import { Limits } from "./components/Limits.tsx";
import { Mark } from "./components/Mark.tsx";
import { Rise } from "./components/motion.tsx";
import { Pairs } from "./components/Pairs.tsx";
import type { Source } from "./components/Arrival.tsx";
import { Plan, type Row } from "./components/Plan.tsx";
import { Route } from "./components/Route.tsx";
import { Sees } from "./components/Sees.tsx";
import type { Mode } from "./components/Share.tsx";
import { report, split, trafficPer } from "./lib/analyze.ts";
import { readPlan, type Plan as PlanData } from "./lib/plan.ts";
import type { Flow, Token } from "./lib/sqd.ts";
import { answer } from "./lib/words.ts";
import { scrollToPlan, smoothScroll } from "./scene/scroll.ts";
import { useFlows, type Pool } from "./useFlows.ts";

// Shares the wallet code with the send form, which the first screen does not need.
const OrderCheck = lazy(() => import("./components/OrderCheck.tsx"));

const NONE: Flow[] = [];
const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const rowsOf = (plan: PlanData) => plan.payments.map(({ address, amount }) => row(String(amount), address));
const addressesOf = (plan: PlanData) => [...new Set(plan.payments.map(({ address }) => address).filter(Boolean))];
const flowsOf = (pool: Pool | null, token: Token) => pool?.flows.filter((flow) => flow.token === token) ?? NONE;

export function App() {
  const { pool, freshness, error } = useFlows();
  const main = useRef<HTMLElement>(null);
  const [arrived] = useState(() => readPlan(location.hash));
  const given = arrived === "damaged" ? null : arrived;
  const [token, setToken] = useState<Token>(given?.token ?? "USDT");
  const [rows, setRows] = useState<Row[]>(() => (given ? rowsOf(given) : [row("137.42")]));
  const [windowSeconds, setWindowSeconds] = useState(given?.windowSeconds ?? 0);
  const [mode, setMode] = useState<Mode>("pay");
  const [source, setSource] = useState<Source | null>(arrived && (arrived === "damaged" ? "damaged" : "link"));
  // Addresses nobody typed here. Each needs the payer's tick before a wallet can open.
  const [linked, setLinked] = useState<string[]>(() => (given ? addressesOf(given) : []));
  const [checked, setChecked] = useState<string[]>([]);

  const flows = useMemo(() => flowsOf(pool, token), [pool, token]);
  const tether = useMemo(() => flowsOf(pool, "USDT"), [pool]);
  const payments = useMemo(() => rows.map((r) => ({ address: r.address.trim(), amount: Number(r.amount) })).filter((r) => r.amount > 0), [rows]);
  const amounts = useMemo(() => payments.map((payment) => payment.amount), [payments]);
  const result = useMemo(() => report(flows, token, amounts), [flows, token, amounts]);
  const payouts = useMemo(() => flows.filter((flow) => flow.dir === "out").length, [flows]);
  const span = pool ? pool.toTime - pool.fromTime : 0;

  useEffect(() => (main.current ? smoothScroll(main.current) : undefined), []);

  const open = useCallback((plan: PlanData | "damaged", from: Source) => {
    setSource(plan === "damaged" ? "damaged" : from);
    setChecked([]);
    setMode("pay");
    if (plan === "damaged") return;
    setToken(plan.token);
    setWindowSeconds(plan.windowSeconds);
    setRows(rowsOf(plan));
    setLinked(addressesOf(plan));
  }, []);
  useEffect(() => {
    const follow = () => {
      const plan = readPlan(location.hash);
      if (plan) open(plan, "link");
    };
    addEventListener("hashchange", follow);
    return () => removeEventListener("hashchange", follow);
  }, [open]);
  // The sections above the plan reach their full height once the payouts are in.
  const settled = pool !== null || error !== null;
  useEffect(() => {
    return source && settled ? scrollToPlan() : undefined;
  }, [source, settled]);

  const changeMode = (next: Mode) => {
    // The address means someone else in the other mode, so it must not carry over.
    setRows((all) => all.map((r) => ({ ...r, address: "" })));
    setSource(null);
    setMode(next);
  };
  const start = useCallback((amount: string) => setRows((all) => [{ id: all[0]?.id ?? crypto.randomUUID(), address: all[0]?.address ?? "", amount }]), []);
  const update = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const breakUp = (target: Row) =>
    setRows((all) => all.flatMap((r) => (r.id === target.id ? split(flows, token, Number(r.amount)).map((a) => row(String(a), r.address)) : r)));
  const [first] = rows;

  return (
    <MotionConfig reducedMotion="user">
      <header className="top">
        <a href="#hero" className="brand"><Mark />Membaur</a>
        <nav aria-label="Main">
          <a href="#how">Ways to send</a>
          <a href="#pairs">Real pairs</a>
          <a href="#order">Order check</a>
          <a href="docs.html">Docs</a>
        </nav>
        <a className="btn dark" href="#plan">Plan a payment</a>
      </header>
      <main ref={main}>
        <Hero
          flows={flows} token={token} amounts={amounts} amount={rows.length === 1 ? (first?.amount ?? "") : String(result.total)}
          answer={answer(result, payouts)} known={pool !== null} error={error}
          onAmount={start} onToken={setToken} onSplit={() => first && breakUp(first)} onJoin={() => start(String(result.total))}
        />
        <Route flows={tether} span={span} />
        {pool && <Pairs flows={tether} pool={pool} freshness={freshness} />}
        <Plan
          flows={flows} until={pool?.toTime ?? 0} token={token} rows={rows} payments={payments} result={result} windowSeconds={windowSeconds} known={pool !== null}
          mode={mode} source={source} linked={linked} checked={checked} onMode={changeMode} onOpenSaved={(plan) => open(plan, "saved")}
          onCheck={(address, on) => setChecked((all) => (on ? [...all, address] : all.filter((other) => other !== address)))}
          traffic={trafficPer(flows, token, windowSeconds, span)}
          onToken={setToken} onWindow={setWindowSeconds} onRow={update} onSplit={breakUp}
          onRemove={(id) => setRows((all) => all.filter((r) => r.id !== id))} onAdd={() => setRows((all) => [...all, row("")])}
          onTrial={(amount) => { setWindowSeconds(0); start(amount); }}
        />
        <section id="order" className="order">
          <Rise className="wrap"><Suspense fallback={<h2>A bad order never reaches your wallet</h2>}><OrderCheck /></Suspense></Rise>
        </section>
        <Sees />
        <Limits />
        <End />
      </main>
    </MotionConfig>
  );
}
