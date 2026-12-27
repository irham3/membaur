import { useCallback, useEffect, useState } from "react";
import { getAddress, type Address } from "viem";
import { CHAIN_ID } from "./lib/hinkal.ts";
import type { Token } from "./lib/sqd.ts";
import { askForAccount, readFunds, switchToBnbChain, walletFor, type Funds } from "./lib/wallet.ts";

const LEFT = "membaur-disconnected";

// Without storage the page still disconnects. A reload may then connect again.
function hasLeft() {
  try {
    return localStorage.getItem(LEFT) !== null;
  } catch {
    return false;
  }
}
function setLeft(left: boolean) {
  try {
    if (left) localStorage.setItem(LEFT, "1");
    else localStorage.removeItem(LEFT);
  } catch {
    // See above.
  }
}

/**
 * The connected account and its balances. A reload picks up an account the wallet already shares, without a prompt.
 * This is what the page shows, not a security check: the wallet signs and the contracts decide.
 */
export function useWallet(token: Token) {
  const [provider, setProvider] = useState(() => window.ethereum);
  const [address, setAddress] = useState<Address | null>(null);
  const [chainId, setChainId] = useState<number | null>(null);
  const [reading, setReading] = useState<{ of: string; funds: Funds | "failed" } | null>(null);
  const [round, setRound] = useState(0);
  const onChain = chainId === CHAIN_ID;

  useEffect(() => {
    // Some wallets add themselves after the page has started.
    const found = () => setProvider(window.ethereum);
    addEventListener("ethereum#initialized", found, { once: true });
    return () => removeEventListener("ethereum#initialized", found);
  }, []);

  useEffect(() => {
    if (!provider) return;
    const accounts = ([first]: readonly Address[]) => { if (!hasLeft()) setAddress(first ? getAddress(first) : null); };
    const chain = (id: string) => setChainId(Number(id));
    provider.request({ method: "eth_accounts" }).then(accounts, () => undefined);
    provider.request({ method: "eth_chainId" }).then(chain, () => undefined);
    provider.on("accountsChanged", accounts);
    provider.on("chainChanged", chain);
    return () => {
      provider.removeListener("accountsChanged", accounts);
      provider.removeListener("chainChanged", chain);
    };
  }, [provider]);

  // Balances belong to one account and one token, so an old answer never shows for a new one.
  const of = `${address}-${token}`;
  useEffect(() => {
    if (!address || !onChain) return;
    let stale = false;
    const keep = (funds: Funds | "failed") => { if (!stale) setReading({ of, funds }); };
    readFunds(walletFor(address), token).then(keep, () => keep("failed"));
    return () => { stale = true; };
  }, [address, onChain, token, of, round]);

  const refresh = useCallback(() => setRound((n) => n + 1), []);
  useEffect(() => {
    addEventListener("focus", refresh);
    return () => removeEventListener("focus", refresh);
  }, [refresh]);

  const connect = useCallback(async () => {
    const next = await askForAccount();
    setLeft(false);
    setAddress(getAddress(next));
  }, []);
  const disconnect = useCallback(() => {
    setLeft(true);
    setAddress(null);
    setReading(null);
    // Not every wallet knows this request. The page has let go of the account either way.
    provider?.request({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => undefined);
  }, [provider]);

  return {
    present: provider !== undefined, address, onChain, funds: onChain && reading?.of === of ? reading.funds : null,
    connect, disconnect, refresh, switchChain: switchToBnbChain,
  };
}

export type WalletState = ReturnType<typeof useWallet>;
