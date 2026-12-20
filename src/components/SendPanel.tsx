import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { createWalletClient, custom, erc20Abi, formatUnits, isAddress, publicActions, type EIP1193Provider } from "viem";
import { bsc } from "viem/chains";
import { createOrder, createSession, DECIMALS, orderStatus, type Order, type Payment, type Session, type Signer } from "../lib/hinkal.ts";
import { TOKENS, type Token } from "../lib/sqd.ts";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

const POLL_MS = 5000;
const POLL_LIMIT = 120;

const deadline = (seconds: number) => (seconds ? Math.floor(Date.now() / 1000) + seconds : undefined);

async function connect(provider: EIP1193Provider) {
  const base = createWalletClient({ chain: bsc, transport: custom(provider) });
  const [address] = await base.requestAddresses();
  if (!address) throw new Error("The wallet shared no account.");
  await base.switchChain({ id: bsc.id });
  const client = createWalletClient({ account: address, chain: bsc, transport: custom(provider) }).extend(publicActions);
  const signer: Signer = {
    address,
    signMessage: (message) => client.signMessage({ message }),
    signTypedData: (data) => client.signTypedData(data),
  };
  return { client, signer };
}

type Wallet = Awaited<ReturnType<typeof connect>>;
type Ready = { wallet: Wallet; session: Session; order: Order };
type Props = { token: Token; rows: { address: string; amount: number }[]; windowSeconds: number };

export default function SendPanel({ token, rows, windowSeconds }: Props) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [quoted, setQuoted] = useState("");

  const request = JSON.stringify({ token, rows, windowSeconds });
  const current = ready && quoted === request ? ready : null;
  const hasWallet = window.ethereum !== undefined;
  const valid = rows.length > 0 && rows.every((r) => isAddress(r.address) && r.amount >= 0.01);
  const say = (line: string) => setLog((lines) => [...lines, line]);

  const run = (work: () => Promise<void>) => async () => {
    setBusy(true);
    try {
      await work();
    } catch (cause) {
      say(cause instanceof Error ? (cause.message.split("\n")[0] ?? cause.message) : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const quote = run(async () => {
    if (!window.ethereum) throw new Error("No browser wallet found. Install one, then reload.");
    setReady(null);
    setLog([]);
    const wallet = await connect(window.ethereum);
    say("Sign the session message in your wallet. It moves no funds.");
    const session = await createSession(wallet.signer);
    say("Sign the order: it names every recipient and amount.");
    const payments = rows.map((r) => ({ address: r.address as Payment["address"], amount: r.amount }));
    const order = await createOrder(session, wallet.signer, token, payments, deadline(windowSeconds));
    setReady({ wallet, session, order });
    setQuoted(request);
    say("Quote ready. Nothing has moved yet.");
  });

  const send = run(async () => {
    if (!current) return;
    const { wallet, session, order } = current;
    const { client, signer } = wallet;
    const address = TOKENS[token];
    const balance = await client.readContract({ address, abi: erc20Abi, functionName: "balanceOf", args: [signer.address] });
    if (balance < order.amountIn) throw new Error(`This wallet holds less than ${formatUnits(order.amountIn, DECIMALS)} ${token}.`);
    // The order is single use: once a transaction may have gone out, it cannot be sent twice.
    setReady(null);
    say("Approve exactly the deposit amount.");
    const approval = await client.writeContract({ address, abi: erc20Abi, functionName: "approve", args: [order.approvalAddress, order.amountIn] });
    const approved = await client.waitForTransactionReceipt({ hash: approval });
    if (approved.status !== "success") throw new Error("The approval failed on chain.");
    say("Send the deposit.");
    const hash = await client.sendTransaction({ to: order.tx.to, data: order.tx.data });
    say(`Deposit sent: ${hash}`);
    const receipt = await client.waitForTransactionReceipt({ hash });
    if (receipt.status !== "success") throw new Error("The deposit reverted. No funds entered the pool.");
    say(`Deposit confirmed. Order ${order.orderId}.`);
    let last = "";
    for (let i = 0; i < POLL_LIMIT; i++) {
      // The deposit is already in: a dropped status read must not look like a failed send.
      const status = await orderStatus(session, order.orderId).catch(() => null);
      if (!status) {
        await new Promise((resolve) => setTimeout(resolve, POLL_MS));
        continue;
      }
      const parts = status.scheduledTransactions ?? [];
      const done = parts.filter((p) => p.txHash);
      const line = `Order ${status.status}: ${done.length} of ${parts.length || rows.length} payments on chain.`;
      if (line !== last) say(line);
      last = line;
      if (status.status === "failed") throw new Error("Hinkal reports the order failed. Keep the order id: see Limits.");
      if (parts.length > 0 && done.length === parts.length) {
        done.forEach((p) => say(`Paid: ${p.txHash}`));
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    }
    say("Still scheduled. Hinkal keeps paying after you close this page.");
  });

  return (
    <section className="send" aria-labelledby="send-title">
      <h2 id="send-title">Send it through Hinkal</h2>
      <p className="note">BNB Chain mainnet, real funds. Try a few dollars first.</p>
      <div className="actions">
        <button type="button" onClick={quote} disabled={!hasWallet || !valid || busy}>
          Connect wallet and get quote
        </button>
        {current && (
          <button type="button" className="primary" onClick={send} disabled={busy}>
            Deposit {formatUnits(current.order.amountIn, DECIMALS)} {token}
          </button>
        )}
      </div>
      {!hasWallet && <p className="note">No wallet found in this browser. Checking amounts above works without one.</p>}
      {hasWallet && !valid && <p className="note">Add a recipient address to every payment to get a quote.</p>}
      {current && (
        <p>
          Deposit {formatUnits(current.order.amountIn, DECIMALS)} {token}, of which fee {formatUnits(current.order.fee, DECIMALS)} {token}.
        </p>
      )}
      <ol className="log" aria-live="polite">
        <AnimatePresence initial={false}>
          {log.map((line, i) => (
            <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
              {line}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  );
}
