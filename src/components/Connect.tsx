import { useState } from "react";
import { hasRun } from "../lib/run.ts";
import type { Token } from "../lib/sqd.ts";
import { refused } from "../lib/wallet.ts";
import { TrialButton } from "./TrialButton.tsx";

type Props = { present: boolean; unconfirmed: boolean; token: Token; onConnect: () => Promise<void>; onTrial: (amount: string) => void };

/** Takes the place of the send form until a wallet is connected. */
export function Connect({ present, unconfirmed, token, onConnect, onTrial }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const connect = async () => {
    setBusy(true);
    setProblem("");
    try {
      await onConnect();
    } catch (cause) {
      setProblem(refused(cause) ? "You refused this in the wallet" : cause instanceof Error ? (cause.message.split("\n")[0] ?? "").replace(/\.$/, "") : String(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="send" role="group" aria-labelledby="connect-title">
      <div className="send-text">
        <h3 id="connect-title">{present ? "Connect a wallet to send this" : "Sending needs a wallet"}</h3>
        <p>{present
          ? "Your wallet shows this page its address and balance. You get a quote before anything can move"
          : "This browser has none. Copy the plan link and open it in your wallet app's browser, or add a wallet here. Checking and sharing work without one"}</p>
        {hasRun() && <p><b>An order was started in this tab. Connect the wallet that paid to follow it</b></p>}
        {present && unconfirmed && <p><b>Tick the addresses above first</b></p>}
      </div>
      <div className="actions">
        {present
          ? <button type="button" className="btn dark" onClick={connect} disabled={busy || unconfirmed}>{busy ? "Waiting for your wallet" : "Connect a wallet"}</button>
          : <a className="btn dark" href="https://ethereum.org/wallets/find-wallet/" target="_blank" rel="noreferrer">Find a wallet</a>}
        <TrialButton token={token} onTrial={onTrial} />
      </div>
      <p role="status">{problem}</p>
    </div>
  );
}
