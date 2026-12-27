import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { erc20Abi, isAddress, parseUnits, type Address } from "viem";
import {
  createOrder, createSession, DECIMALS, orderStatus, progress, recoverStuck, stuckAmount, type Order, type Payment, type Session,
} from "../lib/hinkal.ts";
import { explorer, loadRun, record, saveRun, type Run } from "../lib/run.ts";
import { TOKENS, type Token } from "../lib/sqd.ts";
import { readFunds, refused, rehearse, shortfall, switchToBnbChain, units, wait, walletFor, type Wallet } from "../lib/wallet.ts";
import { useMounted } from "../useMounted.ts";
import type { WalletState } from "../useWallet.ts";
import { TRIAL_AMOUNT, TrialButton } from "./TrialButton.tsx";

const POLL_MS = 5000;
const POLL_LIMIT = 120;
const QUOTE_MS = 5 * 60_000;

const deadline = (seconds: number) => (seconds ? Math.floor(Date.now() / 1000) + seconds : undefined);
const stamp = () => Date.now();
const isStale = (quotedAt: number) => stamp() - quotedAt > QUOTE_MS;

/** The wallet lacks something it can receive, so the page offers its address. */
class Shortfall extends Error {}

type Ready = { wallet: Wallet; session: Session; order: Order; quotedAt: number };
type Line = { text: string; hash?: string };
type Props = {
  address: Address; onChain: boolean; funds: WalletState["funds"]; onRefresh: () => void;
  token: Token; rows: { address: string; amount: number }[]; windowSeconds: number; unconfirmed: boolean; onTrial: (amount: string) => void;
};

async function requireFunds(wallet: Wallet, token: Token, needed: bigint) {
  const missing = shortfall(await readFunds(wallet, token), token, needed);
  if (missing) throw new Shortfall(missing);
}

/** Belongs to one account: the page mounts a new one when the account changes. */
export default function SendPanel({ address, onChain, funds, onRefresh, token, rows, windowSeconds, unconfirmed, onTrial }: Props) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [run, setRun] = useState<Run | null>(() => loadRun(address));
  const [log, setLog] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [quoted, setQuoted] = useState("");
  const [copied, setCopied] = useState("");
  const [short, setShort] = useState(false);

  const request = JSON.stringify({ token, rows, windowSeconds });
  const current = ready && quoted === request ? ready : null;
  const valid = rows.length > 0 && rows.every((r) => isAddress(r.address) && r.amount >= 0.01);
  const needed = parseUnits(rows.reduce((sum, r) => sum + r.amount, 0).toFixed(6), DECIMALS);
  // Once a send has started its log leads, and the quote checks the balance again anyway.
  const lacking = valid && !log.length && funds && funds !== "failed" ? shortfall(funds, token, needed) : null;
  const hint = !onChain ? "Your wallet is on another network"
    : unconfirmed ? "Tick the addresses above to get a quote"
    : !valid ? "Add a valid address to every payment to get a quote"
    : lacking;
  const isOpen = useMounted();
  // Once the account changes or the form closes, no new wallet prompt may follow.
  const requireOpen = () => {
    if (!isOpen()) throw new Error("The send form closed. Nothing more was sent.");
  };
  const say = (text: string, hash?: string) => setLog((lines) => [...lines, { text, hash }]);
  const keep = (next: Run | null) => {
    saveRun(address, next);
    setRun(next);
  };

  const guard = (work: () => Promise<void>) => async () => {
    setBusy(true);
    setShort(false);
    try {
      await work();
    } catch (cause) {
      if (cause instanceof Shortfall) setShort(true);
      if (refused(cause)) say("You refused this in the wallet. Nothing was sent.");
      else say(cause instanceof Error ? (cause.message.split("\n")[0] ?? cause.message) : String(cause));
    } finally {
      setBusy(false);
    }
  };

  const quote = guard(async () => {
    setReady(null);
    setLog([]);
    await switchToBnbChain();
    const wallet = walletFor(address);
    await requireFunds(wallet, token, needed);
    say("1 of 4. Sign the session message in your wallet. It moves no funds.");
    const session = await createSession(wallet.signer);
    requireOpen();
    say("2 of 4. Sign the order within a minute. It names every recipient and amount.");
    const payments = rows.map((r) => ({ address: r.address as Payment["address"], amount: r.amount }));
    const order = await createOrder(session, wallet.signer, token, payments, deadline(windowSeconds));
    setReady({ wallet, session, order, quotedAt: stamp() });
    setQuoted(request);
    say("Quote ready. Nothing has moved yet.");
  });

  const follow = async (started: Run) => {
    let last = "";
    for (let i = 0; i < POLL_LIMIT && isOpen(); i++) {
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
          onRefresh();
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
    requireOpen();
    const approval = await client.writeContract({ address: TOKENS[token], abi: erc20Abi, functionName: "approve", args: [order.approvalAddress, order.amountIn] });
    const approved = await client.waitForTransactionReceipt({ hash: approval });
    if (approved.status !== "success") throw new Error("The approval failed on chain. No deposit was sent.");
    await rehearse(wallet, order);
    requireOpen();
    say("4 of 4. Send the deposit.");
    // The order is single use. From here on a deposit may be out, so only a clear refusal brings the quote back.
    const pending: Run = { from: address, orderId: order.orderId, deposit: null, token, deposited: units(order.amountIn), fee: units(order.fee), payouts: [], session };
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
    await switchToBnbChain();
    const { signer } = walletFor(address);
    say("Sign the session message. It moves no funds.");
    const session = await createSession(signer);
    const stuck = await stuckAmount(session, token);
    if (stuck === 0n) {
      say(`No stuck ${token} for this wallet.`);
      return;
    }
    requireOpen();
    say(`${units(stuck)} ${token} is stuck. Sign to send it back to this wallet.`);
    const hashes = await recoverStuck(session, signer, token);
    hashes.forEach((hash) => say("Recovered", hash));
  });

  const copyAddress = guard(async () => {
    await navigator.clipboard.writeText(address).catch(() => undefined);
    say(`Your wallet's address: ${address}`);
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
        {hint && <p><b>{hint.replace(/\.$/, "")}</b></p>}
      </div>
      <div className="send-work">
        <div className="actions">
          {!onChain ? (
            <button key="switch" type="button" className="btn dark" onClick={guard(switchToBnbChain)} disabled={busy}>Switch to BNB Chain</button>
          ) : lacking ? (
            <button key="again" type="button" className="btn dark" onClick={onRefresh}>Check the balance again</button>
          ) : current ? (
            <button key="deposit" type="button" className="btn dark" onClick={send} disabled={busy || unconfirmed}>Deposit {units(current.order.amountIn)} {token}</button>
          ) : (
            <button key="quote" type="button" className="btn dark" onClick={quote} disabled={hint !== null || busy}>Get a quote</button>
          )}
          <TrialButton token={token} disabled={busy} onTrial={onTrial} />
          {(short || lacking) && <button type="button" className="btn light" onClick={copyAddress} disabled={busy}>Copy this wallet's address</button>}
          <button type="button" className="btn light" onClick={recover} disabled={busy}>Check for stuck funds</button>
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
