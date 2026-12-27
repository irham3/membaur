import { money } from "../lib/format.ts";
import type { Token } from "../lib/sqd.ts";
import { units } from "../lib/wallet.ts";
import type { WalletState } from "../useWallet.ts";
import { BnbChainSymbol } from "./logos.tsx";

type Props = { address: string; onChain: boolean; funds: WalletState["funds"]; token: Token; onDisconnect: () => void };

export function Account({ address, onChain, funds, token, onDisconnect }: Props) {
  const balance = !onChain ? null : funds === null ? "Reading balance" : funds === "failed" ? "Balance not read" : `${money(Number(units(funds.token)))} ${token}`;
  return (
    <div className="account" role="group" aria-label="Your wallet">
      {onChain ? <span className="chain"><BnbChainSymbol /><span className="name">BNB Chain</span></span> : <span className="chain">Other network</span>}
      <code title={address}>{address.slice(0, 6)}…{address.slice(-4)}</code>
      {balance && <b>{balance}</b>}
      <button type="button" className="btn light" onClick={onDisconnect}>Disconnect</button>
    </div>
  );
}
