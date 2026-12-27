import { MotionConfig } from "motion/react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { End } from "./components/End.tsx";
import { Hero } from "./components/Hero.tsx";
import { InApp } from "./components/InApp.tsx";
import { Limits } from "./components/Limits.tsx";
import { Mark } from "./components/Mark.tsx";
import { Rise } from "./components/motion.tsx";
import { Pairs } from "./components/Pairs.tsx";
import { Route } from "./components/Route.tsx";
import { Sees } from "./components/Sees.tsx";
import { report, split } from "./lib/analyze.ts";
import { writePlan } from "./lib/plan.ts";
import type { Token } from "./lib/sqd.ts";
import { answer } from "./lib/words.ts";
import { smoothScroll } from "./scene/scroll.ts";
import { flowsOf, useFlows } from "./useFlows.ts";

// Shares the wallet code with the app, which the first screen does not need.
const OrderCheck = lazy(() => import("./components/OrderCheck.tsx"));

const EXAMPLE = "137.42";

export function Landing() {
  const { pool, freshness, error } = useFlows();
  const main = useRef<HTMLElement>(null);
  const [token, setToken] = useState<Token>("USDT");
  const [typed, setTyped] = useState([EXAMPLE]);
  // Only an amount the visitor picked goes along to the app.
  const [own, setOwn] = useState(false);

  const flows = useMemo(() => flowsOf(pool, token), [pool, token]);
  const tether = useMemo(() => flowsOf(pool, "USDT"), [pool]);
  const amounts = useMemo(() => typed.map(Number).filter((amount) => amount > 0), [typed]);
  const result = useMemo(() => report(flows, token, amounts), [flows, token, amounts]);
  const payouts = useMemo(() => flows.filter((flow) => flow.dir === "out").length, [flows]);
  const span = pool ? pool.toTime - pool.fromTime : 0;
  const plan = own && writePlan({ token, windowSeconds: 0, payments: amounts.map((amount) => ({ address: "", amount })) });
  const app = plan ? `app#${plan}` : "app";

  useEffect(() => (main.current ? smoothScroll(main.current) : undefined), []);
  const change = useCallback((amount: string) => {
    setTyped([amount]);
    setOwn(true);
  }, []);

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
        <a className="btn dark" href={app}>Open the app</a>
      </header>
      <main ref={main}>
        <Hero
          flows={flows} token={token} amounts={amounts} amount={typed.length === 1 ? (typed[0] ?? "") : String(result.total)}
          answer={answer(result, payouts)} known={pool !== null} error={error}
          onAmount={change} onToken={setToken} onSplit={() => setTyped(split(flows, token, result.total).map(String))} onJoin={() => setTyped([String(result.total)])}
          own={own} app={app}
        />
        <Route flows={tether} span={span} />
        {pool && <Pairs flows={tether} pool={pool} freshness={freshness} />}
        <InApp href={app} />
        <section id="order" className="order">
          <Rise className="wrap"><Suspense fallback={<h2>A bad order never reaches your wallet</h2>}><OrderCheck /></Suspense></Rise>
        </section>
        <Sees />
        <Limits />
        <End app={app} />
      </main>
    </MotionConfig>
  );
}
