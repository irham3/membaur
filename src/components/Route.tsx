import { useGSAP } from "@gsap/react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { lookalikes, split, trafficPer } from "../lib/analyze.ts";
import { money } from "../lib/format.ts";
import type { Flow } from "../lib/sqd.ts";
import { RouteField, STEPS } from "../scene/RouteField.ts";
import { scrollToY } from "../scene/scroll.ts";
import { BnbChainSymbol } from "./logos.tsx";

const AMOUNT = 137.42;
const DAY = 86400;
const LENGTH = "+=340%";
/** How far into a step its picture is complete. */
const DONE = 0.8;

type Entry = { text: string; amount: string; mine: boolean; hit?: boolean };
const IN = "You paid Hinkal's pool", OUT = "Hinkal's pool paid them", OTHER = "Hinkal's pool paid someone";

/** What the chain would hold after each way of sending. Other people's payouts are real, yours is an example. */
function records(pieces: number[], others: string[]): Entry[][] {
  const sum = money(AMOUNT), paid = pieces.map((piece) => ({ text: OUT, amount: money(piece), mine: true }));
  const mixed = paid.flatMap((entry, i) => {
    const other = others[i];
    return other === undefined ? [entry] : [{ text: OTHER, amount: other, mine: false }, entry];
  });
  return [
    [{ text: "You paid them", amount: sum, mine: true, hit: true }],
    [{ text: IN, amount: sum, mine: true, hit: true }, { text: OUT, amount: sum, mine: true, hit: true }],
    [{ text: IN, amount: sum, mine: true }, ...paid],
    [{ text: IN, amount: sum, mine: true }, ...mixed],
  ];
}

function splitLine(flows: Flow[], pieces: number[]) {
  const alone = pieces.filter((piece) => lookalikes(flows, "USDT", "out", piece) === 0);
  if (!alone.length) return "Membaur picks sizes other people have used, and every piece now has company";
  return `Membaur picks sizes other people have used. ${pieces.length - alone.length} of ${pieces.length} pieces now have company. ${alone.map(money).join(" and ")} still ${alone.length === 1 ? "stands" : "stand"} alone, and it says so`;
}

export function Route({ flows, span }: { flows: Flow[]; span: number }) {
  const stage = useRef<HTMLDivElement>(null), snow = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null);
  const field = useRef<RouteField>(null), pin = useRef<ScrollTrigger>(null);
  const [step, setStep] = useState(0);

  const pieces = useMemo(() => split(flows, "USDT", AMOUNT), [flows]);
  const ledger = useMemo(
    () => records(pieces, flows.filter((flow) => flow.dir === "out").slice(-3).map((flow) => money(flow.amount))),
    [flows, pieces],
  );
  const traffic = Math.round(trafficPer(flows, "USDT", DAY, span));
  const steps = [
    { title: "Pay directly", text: "One transfer names both wallets. Anyone can read who you paid" },
    { title: "Pay through the pool", text: `Hinkal's pool pays them, so no transfer names you both. But ${AMOUNT} goes in and ${AMOUNT} comes out, and that points back to you` },
    { title: "Let Membaur split it", text: splitLine(flows, pieces) },
    { title: "Spread it over a day", text: `About ${traffic} other transfers cross the pool in a day. Your pieces land between them, at different times` },
  ];

  useGSAP(() => {
    if (!stage.current || !snow.current || !tags.current) return;
    const made = field.current = new RouteField({ stage: stage.current, snow: snow.current, tags: tags.current, onStep: setStep });
    pin.current = ScrollTrigger.create({
      trigger: stage.current, start: () => `top ${document.querySelector(".top")?.clientHeight ?? 0}`, end: LENGTH, pin: true,
      onUpdate: (self) => made.scroll(self.progress),
    });
    return () => {
      field.current = null;
      made.dispose();
    };
  });
  useEffect(() => { field.current?.setPieces(pieces); }, [pieces]);

  const go = (index: number) => {
    if (pin.current) scrollToY(pin.current.start + ((pin.current.end - pin.current.start) * (index + DONE)) / STEPS);
  };
  const entries = ledger[step] ?? [];

  return (
    <section id="how" className="how">
      <div ref={stage} className="stage snowy">
        <div ref={snow} className="snow" aria-hidden="true" />
        <div ref={tags} className="tags" aria-hidden="true" />
        <div className="story">
          <h2>One payment, four ways to send it</h2>
          <ol>
            {steps.map(({ title, text }, i) => (
              <li key={title} className={i === step ? "on" : undefined}>
                <button type="button" aria-expanded={i === step} onClick={() => go(i)}>{title}</button>
                <div><p>{text}</p></div>
              </li>
            ))}
          </ol>
        </div>
        <div className="ledger" role="region" aria-label="What BNB Chain records, an example">
          <div className="ledger-head"><BnbChainSymbol /><b>What BNB Chain records</b><span>Example</span></div>
          <div className="ledger-rows" style={{ "--n": entries.length }}>
            {entries.map(({ text, amount, mine, hit }, i) => (
              <motion.div key={`${step}-${i}`} className={`entry${mine ? " mine" : ""}${hit ? " hit" : ""}`} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.34, delay: i * 0.07 }}>
                <span>{text}</span><i>{amount} USDT</i>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
