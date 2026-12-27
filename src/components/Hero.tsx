import { useEffect, useRef, useState } from "react";
import { cleanAmount } from "../lib/format.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import type { Answer } from "../lib/words.ts";
import { HeroField } from "../scene/HeroField.ts";
import { Swap } from "./motion.tsx";
import { Segmented, TOKEN_OPTIONS } from "./Segmented.tsx";

const EXAMPLES = ["0.02", "1", "137.42"];
const VIEWS = [{ value: "you", label: "You see" }, { value: "others", label: "Others see" }] as const;

type Props = {
  flows: Flow[]; token: Token; amounts: number[]; amount: string; answer: Answer; own: boolean; app: string; known: boolean; error: string | null;
  onAmount: (amount: string) => void; onToken: (token: Token) => void; onSplit: () => void; onJoin: () => void;
};

export function Hero({ flows, token, amounts, amount, answer, own, app, known, error, onAmount, onToken, onSplit, onJoin }: Props) {
  const section = useRef<HTMLElement>(null), snow = useRef<HTMLDivElement>(null), tags = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null), ticket = useRef<HTMLFormElement>(null);
  const field = useRef<HeroField>(null), change = useRef(onAmount);
  const [view, setView] = useState<"you" | "others">("you");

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
          <label htmlFor="amount">{own ? "You pay" : "Type what you pay"}</label>
          <div className="big">
            <input id="amount" inputMode="decimal" value={amount} aria-describedby="answer" onFocus={(event) => { if (!own) event.target.select(); }} onMouseUp={(event) => { if (!own) event.preventDefault(); }} onChange={(event) => onAmount(cleanAmount(event.target.value))} />
            <Segmented label="Token" value={token} options={TOKEN_OPTIONS} onChange={onToken} />
          </div>
          <div className="try">
            <span>Examples</span>
            {EXAMPLES.map((example) => <button key={example} type="button" aria-pressed={whole && amounts[0] === Number(example)} onClick={() => onAmount(example)}>{example}</button>)}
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
            : <div className="answer-actions">
                <a className="btn dark" href={app}>{own && amounts.length ? "Pay this in the app" : "Open the app"}</a>
                <button type="button" className="btn light" disabled={whole && !splittable} onClick={whole ? onSplit : onJoin}>
                  {!whole ? "Put it together" : !known || splittable ? "Split it" : "Too small to split"}
                </button>
              </div>}
        </div>
      </form>
      <Segmented className="view" label="Point of view" value={view} options={VIEWS} onChange={setView} />
    </section>
  );
}
