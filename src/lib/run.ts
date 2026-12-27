// The send in progress for each account, kept in this tab so a reload does not lose track of a deposit.
// The stored key can read the order; moving funds still needs a wallet signature.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { Session } from "./hinkal.ts";
import type { Token } from "./sqd.ts";

const KEY = "membaur-run";

/** `from` is the wallet that pays. `deposit` is null from just before the wallet is asked until it returns a hash. */
/** How the order ended. Without it, paying again could send the money twice. */
export type Outcome = "paid" | "failed" | "never-sent";
export type Run = { from: string; orderId: string; deposit: string | null; token: Token; deposited: string; fee: string; payouts: string[]; session: Session; outcome?: Outcome };

type Saved = Omit<Run, "session" | "from"> & { from?: string; session: { sessionId: string; secretKey: string } };

// Each account has its own place, so paying from one never replaces the order of another. Wallets differ in letter case.
const keyOf = (account: string) => `${KEY}:${account.toLowerCase()}`;

/** `null` forgets the account's order. */
export function saveRun(account: string, run: Run | null) {
  try {
    if (!run) {
      sessionStorage.removeItem(keyOf(account));
      return;
    }
    const session = { sessionId: run.session.sessionId, secretKey: bytesToHex(run.session.secretKey) };
    sessionStorage.setItem(keyOf(account), JSON.stringify({ ...run, session }));
  } catch {
    // Storage can be blocked. The send goes on; only resuming after a reload is lost.
  }
}

/** The account's own order. One saved before accounts were noted sits under the bare key and counts as anyone's. */
export function loadRun(account: string): Run | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(keyOf(account)) ?? sessionStorage.getItem(KEY) ?? "null") as Saved | null;
    return saved && { ...saved, from: account, session: { sessionId: saved.session.sessionId, secretKey: hexToBytes(saved.session.secretKey) } };
  } catch {
    return null;
  }
}

export function hasRun(): boolean {
  try {
    return Object.keys(sessionStorage).some((key) => key.startsWith(KEY));
  } catch {
    return false;
  }
}

export const explorer = (hash: string) => `https://bscscan.com/tx/${hash}`;

/** Payout transactions name the recipients, so listing them next to the deposit links the wallet to each one. */
export const record = (run: Run, withPayouts: boolean) =>
  [
    `Order: ${run.orderId}`,
    `Deposited: ${run.deposited} ${run.token}, of which fee ${run.fee} ${run.token}`,
    `Deposit: ${run.deposit ? explorer(run.deposit) : "hash unknown, check the wallet"}`,
    ...(withPayouts ? run.payouts.map((hash) => `Payout: ${explorer(hash)}`) : [`Payouts completed: ${run.payouts.length}`]),
  ].join("\n");
