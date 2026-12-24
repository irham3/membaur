import { useGSAP } from "@gsap/react";
import { ArrowRight, GithubLogo } from "@phosphor-icons/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionConfig } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Hero } from "./components/Hero.tsx";
import { Leak } from "./components/Leak.tsx";
import { Limits } from "./components/Limits.tsx";
import { Pins } from "./components/Pins.tsx";
import { Plan, type Row } from "./components/Plan.tsx";
import type { Reader } from "./components/readers.ts";
import { Readers } from "./components/Readers.tsx";
import { matches, report, split, trafficPer } from "./lib/analyze.ts";
import type { Token } from "./lib/sqd.ts";
import type { Reveal } from "./scene/drive.ts";
import type { Scene } from "./scene/Scene.ts";
import { useFlows } from "./useFlows.ts";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const DAY = 86400;
const NOISE = 5;
const row = (amount: string, address = ""): Row => ({ id: crypto.randomUUID(), address, amount });
const hasWebGL = () => document.createElement("canvas").getContext("webgl2") !== null;

const Mark = () => (
  <svg viewBox="0 0 64 64" width="34" height="34" aria-hidden="true">
    {[[8, 12], [8, 32], [8, 52], [20, 22], [32, 32], [44, 22], [56, 12], [56, 32], [56, 52]].map(([x, y]) => (
      <circle key={`${x}-${y}`} cx={x} cy={y} r="6.6" fill={x === 56 && y === 32 ? "#d63a16" : "#14233b"} />
    ))}
  </svg>
);

export function App() {
  const { pool, freshness, error } = useFlows();
  const canvas = useRef<HTMLCanvasElement>(null);
  const main = useRef<HTMLElement>(null);
  const rail = useRef<HTMLDivElement>(null);
  const reveal = useRef<Reveal>({ plain: 0, roof: 0, link: 0, pair: 1, snow: 0.3 });
  const walked = useRef("");
  const [scene, setScene] = useState<Scene | null>(null);
  const [flat, setFlat] = useState(() => !hasWebGL());
  const [stage, setStage] = useState(0);
  const [token, setToken] = useState<Token>("USDT");
  const [rows, setRows] = useState<Row[]>(() => [row("137.42")]);
  const [windowSeconds, setWindowSeconds] = useState(0);
  const [pairIndex, setPairIndex] = useState(0);
  const [reader, setReader] = useState<Reader>("chain");

  const flows = useMemo(() => pool?.flows.filter((f) => f.token === token) ?? [], [pool, token]);
  const payments = useMemo(() => rows.map((r) => ({ address: r.address.trim(), amount: Number(r.amount) })).filter((r) => r.amount > 0), [rows]);
  const amounts = useMemo(() => payments.map((p) => p.amount), [payments]);
  const result = useMemo(() => report(flows, token, amounts), [flows, token, amounts]);
  const payouts = useMemo(() => flows.filter((f) => f.dir === "out").length, [flows]);
  const pairs = useMemo(
    () => [...matches(flows)].map(([out, deposit]) => ({ out, deposit, wait: out.t - deposit.t })).sort((a, b) => a.wait - b.wait),
    [flows],
  );
  const shownPairs = useMemo(() => pairs.filter((p) => p.out.amount >= NOISE).slice(0, 8), [pairs]);
  const pair = shownPairs[pairIndex % Math.max(1, shownPairs.length)];
  const span = pool ? pool.toTime - pool.fromTime : 0;

  // The words and the count work first. The scene arrives when it is ready.
  useEffect(() => {
    if (flat) return;
    let stopped = false;
    let stop: (() => void) | undefined;
    Promise.all([import("./scene/Scene.ts"), import("./scene/drive.ts")])
      .then(([{ Scene }, { drive }]) => {
        if (stopped || !canvas.current || !main.current || !rail.current) return;
        const made = new Scene(canvas.current);
        stop = drive(made, { main: main.current, rail: rail.current, reveal: reveal.current, onStage: setStage });
        setScene(made);
      })
      .catch(() => setFlat(true));
    return () => {
      stopped = true;
      stop?.();
    };
  }, [flat]);

  useEffect(() => { if (flows.length) scene?.setFlows(flows); }, [scene, flows]);
  useEffect(() => {
    if (!scene) return;
    // A drag slides the tracks. Everything else walks them in again.
    const shape = `${token}|${amounts.length}`;
    scene.setAmounts(amounts, walked.current !== shape);
    walked.current = shape;
  }, [scene, amounts, token]);
  useEffect(() => { if (scene && pair) scene.setPair(pair.deposit.amount, pair.out.amount); }, [scene, pair]);
  useEffect(() => {
    const plain = reader === "plain" ? 1 : 0, open = reader === "hinkal" ? 1 : 0;
    gsap.to(reveal.current, { plain, pair: 1 - plain, roof: open, link: open, duration: scene?.reduced ? 0 : 1.1, ease: "power2.inOut" });
  }, [reader, scene]);
  useEffect(() => {
    gsap.to(reveal.current, { snow: 0.3 + 0.7 * Math.min(1, windowSeconds / DAY) ** 0.4, duration: 0.8 });
  }, [windowSeconds]);

  useGSAP(() => {
    gsap.matchMedia().add("(prefers-reduced-motion: no-preference)", () => {
      gsap.utils.toArray<HTMLElement>("[data-rise]").forEach((block) => {
        gsap.from(block.children, { y: 34, opacity: 0, duration: 0.7, stagger: 0.09, ease: "power3.out", scrollTrigger: { trigger: block, start: "top 78%" } });
      });
    });
  }, { scope: main });

  const update = (id: string, patch: Partial<Row>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const setFirst = (amount: string) => setRows((all) => all.map((r, i) => (i === 0 ? { ...r, amount } : r)));
  const start = (amount: string) => {
    walked.current = "";
    setRows((all) => [row(amount, all[0]?.address)]);
  };
  const breakUp = (target: Row) =>
    setRows((all) => all.flatMap((r) => (r.id === target.id ? split(flows, token, Number(r.amount)).map((a) => row(String(a), r.address)) : r)));

  return (
    <MotionConfig reducedMotion="user">
      <div className="still" aria-hidden="true" />
      {!flat && <canvas ref={canvas} className={`world${scene ? " ready" : ""}`} aria-hidden="true" />}
      {scene && <Pins scene={scene} stage={stage} token={token} payouts={payouts} poolGone={stage === 2 && reader === "plain"} />}

      <header className={`top${stage === 0 && !flat ? "" : " banked"}`}>
        <a href="#field" className="brand"><Mark />membaur</a>
        <nav aria-label="Main">
          <a href="#cabin">How it leaks</a>
          <a href="#reader">Who can see it</a>
          <a href="#plan">Set up a payment</a>
          <a href="https://github.com/irham3/membaur" aria-label="Code on GitHub"><GithubLogo weight="fill" size={24} /></a>
        </nav>
      </header>

      <main ref={main} className={flat ? "flat" : undefined}>
        <Hero
          token={token} amount={rows[0]?.amount ?? ""} count={result.pieces[0]?.count ?? 0} payouts={payouts}
          away={stage !== 0} pool={pool} error={error} rail={rail}
          onAmount={setFirst} onExample={start} onDrop={() => scene?.setAmounts(amounts, true)}
        />
        <Leak pair={pair} matched={pairs.length} payouts={payouts} days={Math.round(span / DAY)} pool={pool} freshness={freshness} onNext={() => setPairIndex((i) => i + 1)} />
        <Readers reader={reader} onReader={setReader} />
        <Plan
          token={token} rows={rows} payments={payments} result={result} windowSeconds={windowSeconds} known={pool !== null}
          traffic={trafficPer(flows, token, windowSeconds, span)}
          onToken={setToken} onWindow={setWindowSeconds} onRow={update} onSplit={breakUp}
          onRemove={(id) => setRows((all) => all.filter((r) => r.id !== id))} onAdd={() => setRows((all) => [...all, row("")])}
          onTrial={(amount) => { setWindowSeconds(0); start(amount); }}
        />
        <Limits />
        <section id="end" data-stage className="end">
          <div data-rise>
            <h2>Check the amount before you pay</h2>
            <p>Real funds, BNB Chain mainnet. The send flow has not been run with funds yet, so start small.</p>
            <a className="board go" href="#plan">Set up a payment <ArrowRight weight="bold" size={18} aria-hidden /></a>
          </div>
          <footer>
            <a href="https://github.com/irham3/membaur">Code</a>
            <a href="https://github.com/irham3/membaur/blob/main/THREAT-MODEL.md">Threat model</a>
            <a href="https://hinkal.io">Hinkal</a>
            <span>Pool data from the SQD public archive</span>
            <small>The BNB Chain and Hinkal logos belong to their owners, who do not endorse Membaur.</small>
          </footer>
        </section>
      </main>
    </MotionConfig>
  );
}
