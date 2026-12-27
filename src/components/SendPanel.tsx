import { AnimatePresence, motion } from "motion/react";
import { useEffect, useState } from "react";
import { erc20Abi, isAddress, isAddressEqual, parseUnits, type Address, type Hash } from "viem";
import {
  createOrder, createSession, DECIMALS, orderStatus, progress, recoverStuck, stuckAmount, type Order, type Payment, type Session,
} from "../lib/hinkal.ts";
import { explorer, loadRun, saveRun, watchRun, type Outcome, type Run } from "../lib/run.ts";
import { TOKENS, type Token } from "../lib/sqd.ts";
import { allowed, explain, isNobody, readFunds, refused, rehearse, shortfall, switchToBnbChain, units, wait, walletFor, withMoney, type Wallet } from "../lib/wallet.ts";
import type { WalletState } from "../useWallet.ts";
import { useWork } from "../useWork.ts";
import { OrderBar } from "./OrderBar.tsx";
import { TRIAL_AMOUNT, TrialButton } from "./TrialButton.tsx";

const POLL_MS = 5000;
const POLL_LIMIT = 120;
/** Unanswered checks in a row before the page says so. */
const SILENT_LIMIT = 6;
const COINS: readonly Token[] = ["USDT", "USDC"];
const QUOTE_MS = 5 * 60_000;
/** A deposit made earlier is normally in a block by now. */
const RECHECK_MS = 20_000;
/** A wallet prompt has no time limit, so the page says how to get out of one that never answers. */
const NUDGE_MS = 45_000;
const HELP = "https://discord.com/invite/xYGJTJbZy7";

const deadline = (seconds: number) => (seconds ? Math.floor(Date.now() / 1000) + seconds : undefined);
const stamp = () => Date.now();
const isStale = (quotedAt: number) => stamp() - quotedAt > QUOTE_MS;

/** The wallet lacks something it can receive, so the page offers its address. */
class Shortfall extends Error {}

type Ready = { wallet: Wallet; session: Session; order: Order; quotedAt: number };
type Line = { text: string; hash?: string };
type Props = {
  address: Address; onChain: boolean; funds: WalletState["funds"]; onRefresh: () => void;
  token: Token; rows: { address: string; amount: number }[]; complete: boolean; windowSeconds: number; unconfirmed: boolean; onTrial: (amount: string) => void;
};

async function requireFunds(wallet: Wallet, token: Token, needed: bigint) {
  const missing = shortfall(await readFunds(wallet, token), token, needed);
  if (missing) throw new Shortfall(missing);
}

/** Waits until the transaction is in a block. A sped-up one counts, one replaced by something else does not. */
async function mined({ client }: Wallet, hash: Hash, timeout?: number) {
  let replaced = false;
  const receipt = await client.waitForTransactionReceipt({ hash, timeout, onReplaced: ({ reason }) => { replaced = reason !== "repriced"; } }).catch(() => null);
  if (replaced) return { state: "replaced", hash } as const;
  if (!receipt) return { state: "unknown", hash } as const;
  return { state: receipt.status, hash: receipt.transactionHash } as const;
}

/** Belongs to one account: the page mounts a new one when the account changes. */
export default function SendPanel({ address, onChain, funds, onRefresh, token, rows, complete, windowSeconds, unconfirmed, onTrial }: Props) {
  const [ready, setReady] = useState<Ready | null>(null);
  const [run, setRun] = useState<Run | null>(() => loadRun(address));
  const [log, setLog] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const [quoted, setQuoted] = useState("");
  const [following, setFollowing] = useState(false);
  const [short, setShort] = useState(false);

  const request = JSON.stringify({ token, rows, windowSeconds });
  const current = ready && quoted === request ? ready : null;
  const valid = rows.length > 0 && rows.every((r) => isAddress(r.address) && r.amount >= 0.01);
  const needed = rows.reduce((sum, r) => sum + parseUnits(r.amount.toFixed(6), DECIMALS), 0n);
  // Once a send has started its log leads, and the quote checks the balance again anyway.
  const lacking = valid && !log.length && funds && funds !== "failed" ? shortfall(funds, token, needed) : null;
  const unfinished = run !== null && !run.outcome;
  const hint = !onChain ? "Your wallet is on another network"
    : unfinished ? "Your last order has no final answer yet. Check it first, because paying again sends the money again"
    : unconfirmed ? "Tick the addresses above to get a quote"
    : !complete ? "Give every payment an amount, or remove it"
    : !valid ? "Add a valid address to every payment to get a quote"
    : rows.some((r) => isNobody(r.address)) ? "One address belongs to nobody. Money sent there is lost"
    : rows.some((r) => isAddressEqual(r.address as Address, address)) ? "One address is the wallet that pays. Enter the address of the person you pay"
    : lacking;
  const { isOpen, goesOn, begin, stop } = useWork();
  // Once the account changes or the form closes, no new wallet prompt may follow.
  const requireOpen = () => {
    if (!isOpen()) throw new Error("The send form closed. Nothing more was sent.");
  };
  const say = (text: string, hash?: string) => setLog((lines) => [...lines, { text, hash }]);
  const keep = (next: Run | null) => {
    setRun(next);
    return saveRun(address, next);
  };
  useEffect(() => watchRun(address, setRun), [address]);

  /** Another tab can have started an order from this wallet since this one opened. */
  const requireNoOther = () => {
    const other = loadRun(address);
    if (!other || other.outcome) return;
    setRun(other);
    throw new Error("Another tab started an order from this wallet. Check that one first. No deposit was sent from here.");
  };
  const answered = <T,>(prompt: Promise<T>) => {
    const nudge = setTimeout(() => say("Still waiting for your wallet. Open it to answer. If it shows no request, reload this page: an order that has started is kept."), NUDGE_MS);
    return prompt.finally(() => clearTimeout(nudge));
  };
  const onBnbChain = () => answered(switchToBnbChain());
  const signerOf = ({ signer }: Wallet): Wallet["signer"] => ({
    address: signer.address,
    signMessage: (message) => answered(signer.signMessage(message)),
    signTypedData: (data) => answered(signer.signTypedData(data)),
  });

  /** `money` ends every message that does not say what happened to the money. */
  const guard = (work: () => Promise<void>, money = "") => async () => {
    setBusy(true);
    setShort(false);
    try {
      await work();
    } catch (cause) {
      if (cause instanceof Shortfall) setShort(true);
      say(money ? withMoney(explain(cause), money) : explain(cause));
    } finally {
      setBusy(false);
    }
  };

  // Leaving now can hide a prompt that is still open, or an order that is still being paid.
  useEffect(() => {
    if (!busy) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener("beforeunload", ask);
    return () => removeEventListener("beforeunload", ask);
  }, [busy]);

  const quote = guard(async () => {
    setReady(null);
    setLog([]);
    requireNoOther();
    await onBnbChain();
    const wallet = walletFor(address), signer = signerOf(wallet);
    await requireFunds(wallet, token, needed);
    say("1 of 4. Sign the session message in your wallet. It moves no funds.");
    const session = await createSession(signer);
    requireOpen();
    say("2 of 4. Sign the order within a minute. It names every recipient and amount. The fee comes back with the quote.");
    const payments = rows.map((r) => ({ address: r.address as Payment["address"], amount: r.amount }));
    const order = await createOrder(session, signer, token, payments, deadline(windowSeconds));
    setReady({ wallet, session, order, quotedAt: stamp() });
    setQuoted(request);
    say("Quote ready. Nothing has moved yet.");
  }, "No money has moved.");

  const settle = (started: Run, outcome: Outcome) => keep({ ...started, outcome });

  const follow = async (started: Run) => {
    let last = "", silent = 0, known = started;
    for (let i = 0; i < POLL_LIMIT && goesOn(); i++) {
      // The deposit is already in: a dropped status read must not look like a failed send.
      const status = await orderStatus(started.session, started.orderId).catch((cause: unknown) => explain(cause));
      if (typeof status === "string") {
        if (++silent === SILENT_LIMIT) say(`Hinkal has not told us how this order stands (${status.replace(/\.$/, "")}). It answers for 24 hours after the quote. After that, look for the payout at the address you paid.`);
      } else {
        silent = 0;
        const { state, paid, total } = progress(status);
        const line = `Order ${status.status}: ${paid.length} of ${total || "?"} payments completed.`;
        if (line !== last) say(line);
        last = line;
        if (paid.length) {
          known = { ...started, payouts: paid };
          keep(known);
        }
        if (state !== "waiting") {
          paid.forEach((hash) => say("Paid", hash));
          settle(known, state);
          onRefresh();
          if (state === "failed") throw new Error("Hinkal reports a failed payment. Press Check for stuck funds to get back what it still holds.");
          return;
        }
      }
      await wait(POLL_MS);
    }
    say(goesOn() ? "No final answer yet. Hinkal keeps working after you close this page. Check the order again later." : "Stopped checking. Hinkal keeps working on the order.");
  };

  /** From the moment a deposit has a hash until the order is paid, failed or known to have moved nothing. */
  const finish = async (wallet: Wallet, started: Run, hash: Hash, timeout?: number) => {
    const { state, hash: final } = await mined(wallet, hash, timeout);
    if (state === "replaced" || state === "reverted") {
      settle(started, "never-sent");
      throw new Error(state === "reverted" ? "The deposit failed on chain. No money entered the pool, only gas was spent. You can get a new quote." : "The deposit was cancelled or replaced in your wallet. No money entered the pool. You can get a new quote.");
    }
    if (state === "unknown") say("The deposit is not confirmed yet. Do not pay again. We keep asking Hinkal.");
    const sent = { ...started, deposit: final };
    keep(sent);
    await track(() => follow(sent));
  };

  const track = async (work: () => Promise<void>) => {
    begin();
    setFollowing(true);
    await work().finally(() => setFollowing(false));
  };

  /** Everything before the deposit: chain, balance, approval and a test run. */
  const prepare = async (wallet: Wallet, order: Order) => {
    await onBnbChain();
    await requireFunds(wallet, token, order.amountIn);
    requireOpen();
    if (await allowed(wallet, token, order.approvalAddress) >= order.amountIn) {
      say("3 of 4. Your earlier approval covers this deposit.");
    } else {
      say("3 of 4. Approve exactly the deposit amount.");
      const approval = await answered(wallet.client.writeContract({ address: TOKENS[token], abi: erc20Abi, functionName: "approve", args: [order.approvalAddress, order.amountIn] }));
      const { state } = await mined(wallet, approval);
      if (state === "unknown") throw new Error("The approval is not confirmed yet. No deposit was sent. Wait for it in your wallet, then press Deposit again.");
      if (state !== "success") throw new Error("The approval did not go through. No deposit was sent. Press Deposit to try again.");
    }
    await rehearse(wallet, order);
    await onBnbChain();
  };

  const send = guard(async () => {
    if (!current) return;
    const { wallet, session, order, quotedAt } = current;
    if (isStale(quotedAt)) {
      setReady(null);
      throw new Error("This quote is over five minutes old. Get a new one. Nothing has moved.");
    }
    await prepare(wallet, order).catch((cause: unknown) => {
      if (cause instanceof Shortfall) throw cause;
      throw new Error(withMoney(explain(cause), "No deposit was sent."));
    });
    requireNoOther();
    requireOpen();
    say("4 of 4. Send the deposit.");
    // The order is single use. From here on a deposit may be out, so only a clear refusal brings the quote back.
    const pending: Run = { from: address, orderId: order.orderId, deposit: null, token, deposited: units(order.amountIn), fee: units(order.fee), payouts: [], session };
    const previous = run;
    setReady(null);
    if (!keep(pending)) say("This browser blocks storage, so a reload would lose this order. Keep this page open until it is paid.");
    const deposit = await answered(wallet.client.sendTransaction({ to: order.tx.to, data: order.tx.data })).catch((cause: unknown) => {
      if (!refused(cause)) throw new Error("The wallet gave no clear answer. The deposit may have been sent: look in your wallet and check the order below before paying again.");
      keep(previous);
      setReady(current);
      throw new Error("Deposit refused in the wallet. Nothing was sent.");
    });
    const started: Run = { ...pending, deposit };
    keep(started);
    say("Deposit sent", deposit);
    await finish(wallet, started, deposit);
  });

  const resume = guard(async () => {
    if (!run) return;
    setLog([]);
    const { deposit } = run;
    if (deposit && onChain && !run.outcome) await finish(walletFor(address), run, deposit as Hash, RECHECK_MS);
    else await track(() => follow(run));
  });
  const forget = () => {
    keep(null);
    setLog([]);
  };

  const recover = guard(async () => {
    setLog([]);
    await onBnbChain();
    const signer = signerOf(walletFor(address));
    say("Sign the session message. It moves no funds.");
    const session = await createSession(signer);
    const held = await Promise.all(COINS.map(async (coin) => ({ coin, amount: await stuckAmount(session, coin) })));
    const stuck = held.filter(({ amount }) => amount > 0n);
    if (!stuck.length) {
      say("Hinkal holds no stuck USDT or USDC for this wallet.");
      return;
    }
    if (unfinished) say("Your last order is not finished. This money may still be on its way to the person you pay, so check the order first.");
    for (const { coin, amount } of stuck) {
      requireOpen();
      say(`Hinkal still holds ${units(amount)} ${coin}. Sign to send it back to this wallet.`);
      const hashes = await recoverStuck(session, signer, coin);
      if (!hashes.length) say("Hinkal accepted the request but named no transaction. Look at your wallet's balance in a few minutes.");
      hashes.forEach((hash) => say("Sent back", hash));
      if (run?.outcome === "failed" && run.token === coin) settle(run, "returned");
    }
    onRefresh();
  }, "Nothing was sent back.");

  const copyAddress = guard(async () => {
    await navigator.clipboard.writeText(address).catch(() => undefined);
    say(`Your wallet's address: ${address}`);
  });

  const order = run && <OrderBar key={run.orderId} run={run} busy={busy} following={following} onCheck={resume} onStop={stop} onForget={forget} />;

  return (
    <div className="send" role="group" aria-labelledby="send-title">
      <div className="send-text">
        <h3 id="send-title">Send it through Hinkal's pool</h3>
        <p>This moves real funds on BNB Chain in four wallet prompts: two signatures, an approval and a deposit. We have not sent real money with it yet, so start with {TRIAL_AMOUNT} {token}</p>
        <p>You see Hinkal's fee after the second signature, before any money moves. A quote more than 1% plus 1 {token} above your payments is refused</p>
        {run?.outcome === "failed" && !busy && <p><b>Your last order failed.</b> Press Check for stuck funds to get back what Hinkal still holds. If nothing comes back, copy the record and ask <a href={HELP} target="_blank" rel="noreferrer">Hinkal's support</a></p>}
        {hint && !busy && <p><b>{hint.replace(/\.$/, "")}</b></p>}
      </div>
      <div className="send-work">
        {unfinished && order}
        {current && (
          <div className="quote">
            <p>You pay <b>{units(current.order.amountIn)} {token}</b>, with {units(current.order.fee)} {token} as the fee, plus BNB for gas. A deposit cannot be taken back, so check who gets it</p>
            <ul>{rows.map((r, i) => <li key={i}>{r.amount} {token} to <code>{r.address}</code></li>)}</ul>
          </div>
        )}
        <div className="actions">
          {!onChain ? (
            <button key="switch" type="button" className="btn dark" onClick={guard(onBnbChain)} disabled={busy}>Switch to BNB Chain</button>
          ) : unfinished ? null : lacking ? (
            <button key="again" type="button" className="btn dark" onClick={onRefresh}>Check the balance again</button>
          ) : current ? (
            <button key="deposit" type="button" className="btn dark" onClick={send} disabled={busy || unconfirmed}>Deposit {units(current.order.amountIn)} {token}</button>
          ) : (
            <button key="quote" type="button" className="btn dark" onClick={quote} disabled={hint !== null || busy}>Get a quote</button>
          )}
          {!unfinished && !rows.length && <TrialButton token={token} disabled={busy} onTrial={onTrial} />}
          {(short || lacking) && <button type="button" className="btn light" onClick={copyAddress} disabled={busy}>Copy this wallet's address</button>}
          <button type="button" className="btn light" onClick={recover} disabled={busy}>Check for stuck funds</button>
        </div>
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
        {!unfinished && order}
      </div>
    </div>
  );
}
