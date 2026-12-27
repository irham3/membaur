import { useState } from "react";
import { record, type Run } from "../lib/run.ts";

type Props = { run: Run; busy: boolean; following: boolean; onCheck: () => void; onStop: () => void; onForget: () => void };

/** The last order of this account: check it, keep its record, or put it aside. */
export function OrderBar({ run, busy, following, onCheck, onStop, onForget }: Props) {
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState<string | null>(null);
  const copy = async (withPayouts: boolean) => {
    const text = record(run, withPayouts);
    const copied = await navigator.clipboard.writeText(text).then(() => true, () => false);
    setManual(copied ? null : text);
    setStatus(!copied ? "The browser blocked copying. Select the record below" : withPayouts ? "Copied, payouts included" : "Copied without payouts");
  };
  return (
    <>
      <div className="actions">
        {following
          ? <button type="button" className="btn light" onClick={onStop}>Stop checking</button>
          : (run.outcome !== "returned" && run.outcome !== "never-sent") && <button type="button" className={run.outcome ? "btn light" : "btn dark"} onClick={onCheck} disabled={busy}>Check order {run.orderId.slice(0, 8)}</button>}
        <button type="button" className="btn light" onClick={() => copy(false)}>Copy record</button>
        {run.payouts.length > 0 && <button type="button" className="btn light" onClick={() => copy(true)}>Copy record with payouts</button>}
        {(!run.outcome || run.outcome === "failed") && <button type="button" className="btn light" onClick={onForget} disabled={busy}>{run.outcome ? "Forget this order" : "Start another payment"}</button>}
      </div>
      <p role="status">{status || (run.payouts.length ? "A record with payouts ties your wallet to every recipient. Share it only if that is fine" : "")}</p>
      {manual && <textarea className="link-out" aria-label="Record" readOnly rows={5} value={manual} onFocus={(event) => event.target.select()} />}
    </>
  );
}
