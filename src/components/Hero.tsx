import { Pause, Play } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { cleanAmount } from "../lib/format.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import type { Answer } from "../lib/words.ts";
import { HeroField } from "../scene/HeroField.ts";
import { setPaused } from "../scene/layer.ts";
import { Swap } from "./motion.tsx";
import { Segmented, TOKEN_OPTIONS } from "./Segmented.tsx";

const EXAMPLES = ["0.02", "100", "137.42"];
const VIEWS = [{ value: "you", label: "You see" }, { value: "others", label: "Others see" }] as const;

type Props = {
  flows: Flow[]; token: Token; amounts: number[]; amount: string; answer: Answer; known: boolean; error: string | null;
  onAmount: (amount: string) => void; onToken: (token: Token) => void; onSplit: () => void; onJoin: () => void;
};

export function Hero({ flows, token, amounts, amount, answer, known, error, onAmount, onToken, onSplit, onJoin }: Props) {
  const section = useRef<HTMLElement>(null), snow = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null), ticket = useRef<HTMLFormElement>(null);
  const field = useRef<HeroField>(null), change = useRef(onAmount);
  const [view, setView] = useState<"you" | "others">("you");
  const [stopped, setStopped] = useState(false);

  useEffect(() => { change.current = onAmount; }, [onAmount]);
  useEffect(() => {
    if (!section.current || !snow.current || !tags.current || !copy.current || !ticket.current) return;
    const made = field.current = new HeroField({
      section: section.current, snow: snow.current, tags: tags.current, copy: copy.current, ticket: ticket.current,
      onAmount: (next) => change.current(next),
    });
    return () => {
      field.current = null;
      made.dispose();
    };
  }, []);
  useEffect(() => { field.current?.update({ flows, token, amounts, others: view === "others" }); }, [flows, token, amounts, view]);

  const pause = () => {
    setPaused(!stopped);
    setStopped(!stopped);
  };
  const whole = amounts.length < 2, splittable = known && (amounts[0] ?? 0) >= 2;

  return (
    <section ref={section} id="hero" className={`hero snowy${view === "others" ? " others" : ""}`}>
      <div ref={snow} className="snow" aria-hidden="true" />
      <div ref={tags} className="tags" aria-hidden="true" />
      <div ref={copy} className="copy" data-clear>
        <h1>Private payments, <br />checked before you send</h1>
        <p className="lead">Membaur pays someone through Hinkal's pool on BNB Chain, so your wallet never pays them directly. The amount stays public, so see first whether it points back to you</p>
      </div>
      <form ref={ticket} className="ticket" data-clear autoComplete="off" onSubmit={(event) => event.preventDefault()}>
        <div className="ask">
          <label htmlFor="amount">You pay</label>
          <div className="big">
            <input id="amount" inputMode="decimal" value={amount} aria-describedby="answer" onChange={(event) => onAmount(cleanAmount(event.target.value))} />
            <Segmented label="Token" value={token} options={TOKEN_OPTIONS} onChange={onToken} />
          </div>
          <div className="try">
            <span>Try</span>
            {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => onAmount(example)}>{example}</button>)}
            <span className="drag">or drag the red trail</span>
          </div>
        </div>
        <div className="answer">
          <div id="answer" aria-live="polite">
            {error ? <><h2>Past payouts did not load</h2><p>{error.replace(/\.$/, "")}</p></> : (
              <Swap id={known ? answer.title : "reading"}>
                <h2>{known ? answer.title : "Reading past payouts"}</h2>
                <p>{known ? answer.reason : "They come from Hinkal's pool on BNB Chain"}</p>
              </Swap>
            )}
          </div>
          {error
            ? <button type="button" className="btn dark" onClick={() => location.reload()}>Try again</button>
            : <button type="button" className="btn dark" disabled={whole && !splittable} onClick={whole ? onSplit : onJoin}>
                {!whole ? "Put it back together" : !known || splittable ? "Split it into common sizes" : "Too small to split"}
              </button>}
        </div>
      </form>
      <Segmented className="view" label="Point of view" value={view} options={VIEWS} onChange={setView} />
      <button type="button" className="pause" data-clear aria-label={stopped ? "Play motion" : "Pause motion"} onClick={pause}>
        {stopped ? <Play weight="fill" size={14} aria-hidden /> : <Pause weight="fill" size={14} aria-hidden />}
        <b>{stopped ? "Play motion" : "Pause motion"}</b>
      </button>
    </section>
  );
}
