// The one send in progress, kept in this tab so a reload does not lose track of a deposit.
// The stored key can read the order; moving funds still needs a wallet signature.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { Session } from "./hinkal.ts";
import type { Token } from "./sqd.ts";

const KEY = "membaur-run";

/** `from` is the wallet that pays. `deposit` is null from just before the wallet is asked until it returns a hash. */
export type Run = { from: string; orderId: string; deposit: string | null; token: Token; deposited: string; fee: string; payouts: string[]; session: Session };

export function saveRun(run: Run | null) {
  try {
    if (!run) {
      sessionStorage.removeItem(KEY);
      return;
    }
    const session = { sessionId: run.session.sessionId, secretKey: bytesToHex(run.session.secretKey) };
    sessionStorage.setItem(KEY, JSON.stringify({ ...run, session }));
  } catch {
    // Storage can be blocked. The send goes on; only resuming after a reload is lost.
  }
}

type Saved = Omit<Run, "session" | "from"> & { from?: string; session: { sessionId: string; secretKey: string } };

const stored = () => JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Saved | null;

/** Null when the run belongs to another account. Runs saved before accounts were noted count as this one's. */
export function loadRun(account: string): Run | null {
  try {
    const saved = stored(), from = saved?.from ?? account;
    if (!saved || from !== account) return null;
    return { ...saved, from, session: { sessionId: saved.session.sessionId, secretKey: hexToBytes(saved.session.secretKey) } };
  } catch {
    return null;
  }
}

export function hasRun(): boolean {
  try {
    return stored() !== null;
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
