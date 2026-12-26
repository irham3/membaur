import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  BaseError, createWalletClient, custom, erc20Abi, formatUnits, isAddress, parseEther, parseUnits, publicActions,
  UserRejectedRequestError, type EIP1193Provider,
} from "viem";
import { bsc } from "../lib/chain.ts";
import {
  createOrder, createSession, DECIMALS, orderStatus, progress, recoverStuck, stuckAmount,
  type Order, type Payment, type Session, type Signer,
} from "../lib/hinkal.ts";
import { explorer, loadRun, record, saveRun, type Run } from "../lib/run.ts";
import { TOKENS, type Token } from "../lib/sqd.ts";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

const POLL_MS = 5000;
const POLL_LIMIT = 120;
const QUOTE_MS = 5 * 60_000;
/** Past deposits used up to 1.7M gas at up to 0.15 gwei. */
const GAS_RESERVE = parseEther("0.0004");
const TRIAL_AMOUNT = "3";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const deadline = (seconds: number) => (seconds ? Math.floor(Date.now() / 1000) + seconds : undefined);
const stamp = () => Date.now();
const isStale = (quotedAt: number) => stamp() - quotedAt > QUOTE_MS;
const refused = (cause: unknown) => cause instanceof BaseError && cause.walk((e) => e instanceof UserRejectedRequestError) !== null;
const units = (value: bigint) => formatUnits(value, DECIMALS);

/** The wallet lacks something it can receive, so the page offers its address. */
class Shortfall extends Error {
  readonly address: string;
  constructor(message: string, address: string) {
    super(message);
    this.address = address;
  }
}

async function connect() {
  if (!window.ethereum) throw new Error("No browser wallet found. Install one, then reload.");
  const transport = custom(window.ethereum);
  const base = createWalletClient({ chain: bsc, transport });
  const [address] = await base.requestAddresses();
  if (!address) throw new Error("The wallet shared no account.");
  await base.switchChain({ id: bsc.id }).catch(async (cause: { code?: number }) => {
    if (refused(cause)) throw new Error("Membaur works on BNB Chain only. Allow the network change in your wallet, then try again.");
    if (cause.code !== 4902) throw cause;
    await base.addChain({ chain: bsc });
    await base.switchChain({ id: bsc.id });
  });
  const client = createWalletClient({ account: address, chain: bsc, transport }).extend(publicActions);
  const signer: Signer = {
    address,
    signMessage: (message) => client.signMessage({ message }),
    signTypedData: (data) => client.signTypedData(data),
  };
  return { client, signer };
}

type Wallet = Awaited<ReturnType<typeof connect>>;
type Ready = { wallet: Wallet; session: Session; order: Order; quotedAt: number };
type Line = { text: string; hash?: string };
type Props = { token: Token; rows: { address: string; amount: number }[]; windowSeconds: number; unconfirmed: boolean; onTrial: (amount: string) => void };

async function requireFunds({ client, signer }: Wallet, token: Token, needed: bigint) {
  const [held, gas] = await Promise.all([
    client.readContract({ address: TOKENS[token], abi: erc20Abi, functionName: "balanceOf", args: [signer.address] }),
    client.getBalance({ address: signer.address }),
  ]);
  if (held < needed) throw new Shortfall(`This wallet holds ${units(held)} ${token} and needs at least ${units(needed)}. Send ${token} to it on BNB Chain, or lower the amount.`, signer.address);
  if (gas < GAS_RESERVE) throw new Shortfall(`This wallet needs about ${units(GAS_RESERVE)} BNB for gas. Send BNB to it on BNB Chain.`, signer.address);
}

/** Runs the deposit without sending it. The wallet's node can lag a block behind the approval, so it retries. */
async function rehearse({ client, signer }: Wallet, order: Order) {
  for (let attempt = 1; ; attempt++) {
    try {
      await client.call({ account: signer.address, to: order.tx.to, data: order.tx.data });
      return;
    } catch {
      if (attempt === 4) throw new Error("A test run of the deposit failed, so it was not sent. Your funds are still in your wallet, and the approval stays until you use or revoke it.");
      await wait(1500);
    }
  }
}

export default function SendPanel({ token, rows, windowSeconds, unconfirmed, onTrial }: Props) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [run, setRun] = useState<Run | null>(loadRun);
  const [log, setLog] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [quoted, setQuoted] = useState("");
  const [copied, setCopied] = useState("");
  const [short, setShort] = useState<string | null>(null);

  const request = JSON.stringify({ token, rows, windowSeconds });
  const current = ready && quoted === request ? ready : null;
  const hasWallet = window.ethereum !== undefined;
  const valid = rows.length > 0 && rows.every((r) => isAddress(r.address) && r.amount >= 0.01);
  const hint = !hasWallet ? "This browser has no wallet. Copy the plan link below and open it in your wallet app's browser"
    : !valid ? "Add a valid address to every payment to get a quote"
    : unconfirmed ? "Tick the addresses above to get a quote" : null;
  const say = (text: string, hash?: string) => setLog((lines) => [...lines, { text, hash }]);
  const keep = (next: Run | null) => {
    saveRun(next);
    setRun(next);
  };

  const guard = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setShort(null);
    try {
      await work();
    } catch (cause) {
      if (cause instanceof Shortfall) setShort(cause.address);
      if (refused(cause)) say("You refused this in the wallet. Nothing was sent.");
      else say(cause instanceof Error ? (cause.message.split("\n")[0] ?? cause.message) : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const quote = guard(async () => {
    setReady(null);
    setLog([]);
    const wallet = await connect();
    await requireFunds(wallet, token, parseUnits(rows.reduce((sum, r) => sum + r.amount, 0).toFixed(6), DECIMALS));
    say("1 of 4. Sign the session message in your wallet. It moves no funds.");
    const session = await createSession(wallet.signer);
    say("2 of 4. Sign the order within a minute. It names every recipient and amount.");
    const payments = rows.map((r) => ({ address: r.address as Payment["address"], amount: r.amount }));
    const order = await createOrder(session, wallet.signer, token, payments, deadline(windowSeconds));
    setReady({ wallet, session, order, quotedAt: stamp() });
    setQuoted(request);
    say("Quote ready. Nothing has moved yet.");
  });

  const follow = async (started: Run) => {
    let last = "";
    for (let i = 0; i < POLL_LIMIT; i++) {
      // The deposit is already in: a dropped status read must not look like a failed send.
      const status = await orderStatus(started.session, started.orderId).catch(() => null);
      if (status) {
        const { state, paid, total } = progress(status);
        const line = `Order ${status.status}: ${paid.length} of ${total || "?"} payments completed.`;
        if (line !== last) say(line);
        last = line;
        if (paid.length) keep({ ...started, payouts: paid });
        if (state === "failed") throw new Error("Hinkal reports a failed payment. Use Check for stuck funds below.");
        if (state === "paid") {
          paid.forEach((hash) => say("Paid", hash));
          return;
        }
      }
      await wait(POLL_MS);
    }
    say("No final answer yet. Hinkal keeps working after you close this page. Check the order again later.");
  };

  const send = guard(async () => {
    if (!current) return;
    const { wallet, session, order, quotedAt } = current;
    const { client } = wallet;
    if (isStale(quotedAt)) {
      setReady(null);
      throw new Error("This quote is over five minutes old. Get a new one. Nothing has moved.");
    }
    await requireFunds(wallet, token, order.amountIn);
    say("3 of 4. Approve exactly the deposit amount.");
    const approval = await client.writeContract({ address: TOKENS[token], abi: erc20Abi, functionName: "approve", args: [order.approvalAddress, order.amountIn] });
    const approved = await client.waitForTransactionReceipt({ hash: approval });
    if (approved.status !== "success") throw new Error("The approval failed on chain. No deposit was sent.");
    await rehearse(wallet, order);
    say("4 of 4. Send the deposit.");
    // The order is single use. From here on a deposit may be out, so only a clear refusal brings the quote back.
    const pending: Run = { orderId: order.orderId, deposit: null, token, deposited: units(order.amountIn), fee: units(order.fee), payouts: [], session };
    const previous = run;
    setReady(null);
    keep(pending);
    setCopied("");
    const deposit = await client.sendTransaction({ to: order.tx.to, data: order.tx.data }).catch((cause: unknown) => {
      if (!refused(cause)) throw new Error("The wallet gave no clear answer. The deposit may have been sent: look in your wallet and check the order below before paying again.");
      keep(previous);
      setReady(current);
      throw new Error("Deposit refused in the wallet. Nothing was sent.");
    });
    const started: Run = { ...pending, deposit };
    keep(started);
    say("Deposit sent", deposit);
    const receipt = await client.waitForTransactionReceipt({ hash: deposit });
    if (receipt.status !== "success") throw new Error("The deposit reverted. No funds entered the pool.");
    await follow(started);
  });

  const resume = guard(async () => {
    if (!run) return;
    setLog([]);
    await follow(run);
  });

  const recover = guard(async () => {
    setLog([]);
    const { signer } = await connect();
    say("Sign the session message. It moves no funds.");
    const session = await createSession(signer);
    const stuck = await stuckAmount(session, token);
    if (stuck === 0n) {
      say(`No stuck ${token} for this wallet.`);
      return;
    }
    say(`${units(stuck)} ${token} is stuck. Sign to send it back to this wallet.`);
    const hashes = await recoverStuck(session, signer, token);
    hashes.forEach((hash) => say("Recovered", hash));
  });

  const copyAddress = guard(async () => {
    if (!short) return;
    await navigator.clipboard.writeText(short).catch(() => undefined);
    say(`Your wallet's address: ${short}`);
  });

  const copy = (withPayouts: boolean) =>
    guard(async () => {
      if (!run) return;
      await navigator.clipboard.writeText(record(run, withPayouts)).catch(() => {
        throw new Error("The browser blocked copying. Use the links in the list, or your wallet's history.");
      });
      setCopied(withPayouts ? "Copied, payouts included" : "Copied without payouts");
    });

  return (
    <div className="send" role="group" aria-labelledby="send-title">
      <div className="send-text">
        <h3 id="send-title">Send it through Hinkal's pool</h3>
        <p>This moves real funds on BNB Chain in four wallet prompts: two signatures, an approval and a deposit. We have not sent real money with it yet, so try {TRIAL_AMOUNT} {token} first</p>
        {hint && <p><b>{hint}</b></p>}
      </div>
      <div className="send-work">
        <div className="actions">
          {current ? (
            <button key="deposit" type="button" className="btn dark" onClick={send} disabled={busy || unconfirmed}>Deposit {units(current.order.amountIn)} {token}</button>
          ) : (
            <button key="quote" type="button" className="btn dark" onClick={quote} disabled={hint !== null || busy}>Connect a wallet and get a quote</button>
          )}
          <button type="button" className="btn light" onClick={() => onTrial(TRIAL_AMOUNT)} disabled={busy}>Set up a {TRIAL_AMOUNT} {token} trial</button>
          {short && <button type="button" className="btn light" onClick={copyAddress} disabled={busy}>Copy this wallet's address</button>}
          {!hasWallet && <a className="btn light" href="https://ethereum.org/wallets/find-wallet/" target="_blank" rel="noreferrer">Find a wallet</a>}
          {hasWallet && <button type="button" className="btn light" onClick={recover} disabled={busy}>Check for stuck funds</button>}
        </div>
        {current && (
          <div className="quote">
            <p>You deposit {units(current.order.amountIn)} {token}, of which {units(current.order.fee)} {token} is the fee. Check who gets it</p>
            <ul>{rows.map((r, i) => <li key={i}>{r.amount} {token} to <code>{r.address}</code></li>)}</ul>
          </div>
        )}
        <ol className="log" aria-live="polite">
          <AnimatePresence initial={false}>
            {log.map(({ text, hash }, i) => (
              <motion.li key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                {hash ? text : text.replace(/\.$/, "")}
                {hash && <>: <a href={explorer(hash)} target="_blank" rel="noreferrer">{hash}</a></>}
              </motion.li>
            ))}
          </AnimatePresence>
        </ol>
        {run && (
          <div className="actions">
            <button type="button" className="btn light" onClick={resume} disabled={busy}>Check order {run.orderId.slice(0, 8)}</button>
            <button type="button" className="btn light" onClick={copy(false)}>Copy record</button>
            {run.payouts.length > 0 && <button type="button" className="btn light" onClick={copy(true)}>Copy record with payouts</button>}
            <p role="status">{copied || "A record with payouts ties your wallet to every recipient. Share it only if that is fine"}</p>
          </div>
        )}
      </div>
    </div>
  );
}
