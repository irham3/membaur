import { useState } from "react";
import { hasRun } from "../lib/run.ts";
import type { Token } from "../lib/sqd.ts";
import { explain } from "../lib/wallet.ts";
import { TrialButton } from "./TrialButton.tsx";

type Props = { ready: boolean; empty: boolean; present: boolean; unconfirmed: boolean; token: Token; onConnect: () => Promise<void>; onTrial: (amount: string) => void };

/** Takes the place of the send form until a wallet is connected. */
export function Connect({ ready, empty, present, unconfirmed, token, onConnect, onTrial }: Props) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const connect = async () => {
    setBusy(true);
    setProblem("");
    try {
      await onConnect();
    } catch (cause) {
      setProblem(explain(cause).replace(/\.$/, ""));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="send" role="group" aria-labelledby="connect-title">
      <div className="send-text">
        <h2 className="sub" id="connect-title">{present ? "Connect a wallet to send this" : "Sending needs a wallet"}</h2>
        <p>{present
          ? "Your wallet shows this page its address and balance. You see the full cost, fee included, before anything can move"
          : "This browser has none. Copy the plan link and open it in your wallet app's browser, or add a wallet here. Checking and sharing work without one"}</p>
        {hasRun() && <p><b>An order from this browser is not finished. Connect the wallet that paid to follow it</b></p>}
        {present && unconfirmed && <p><b>Tick the addresses above first</b></p>}
      </div>
      <div className="actions">
        {present
          ? <button type="button" className={ready ? "btn dark" : "btn light"} onClick={connect} disabled={busy || unconfirmed}>{busy ? "Waiting for your wallet" : "Connect a wallet"}</button>
          : <a className="btn light" href="https://www.bnbchain.org/en/wallets" target="_blank" rel="noreferrer">Find a wallet</a>}
        {empty && <TrialButton token={token} onTrial={onTrial} />}
      </div>
      <p role="status">{problem}</p>
    </div>
  );
}
