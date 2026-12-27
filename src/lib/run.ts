// The last order of each account. One without a good end stays in this browser until it has one, so that a closed
// tab does not lose a deposit. A finished one stays in the tab only.
// The stored key can read the order; moving funds still needs a wallet signature.
import { bytesToHex, hexToBytes } from "@noble/hashes/utils.js";
import type { Session } from "./hinkal.ts";
import type { Token } from "./sqd.ts";

const KEY = "membaur-run";

/** How the order ended. Without it, paying again could send the money twice. */
export type Outcome = "paid" | "failed" | "returned" | "never-sent";
/** `from` is the wallet that pays. `deposit` is null from just before the wallet is asked until it returns a hash. */
export type Run = { from: string; orderId: string; deposit: string | null; token: Token; deposited: string; fee: string; payouts: string[]; session: Session; outcome?: Outcome };

type Saved = Omit<Run, "session" | "from"> & { session: { sessionId: string; secretKey: string } };

// Each account has its own place, so paying from one never replaces the order of another. Wallets differ in letter case.
const keyOf = (account: string) => `${KEY}:${account.toLowerCase()}`;
const isOpen = ({ outcome }: Run) => !outcome || outcome === "failed";

/** `null` forgets the account's order. Returns whether the browser kept it: storage can be blocked. */
export function saveRun(account: string, run: Run | null): boolean {
  const key = keyOf(account);
  try {
    if (run) {
      const session = { sessionId: run.session.sessionId, secretKey: bytesToHex(run.session.secretKey) };
      (isOpen(run) ? localStorage : sessionStorage).setItem(key, JSON.stringify({ ...run, session }));
    }
    if (!run || isOpen(run)) sessionStorage.removeItem(key);
    if (!run || !isOpen(run)) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function isSaved(value: unknown): value is Saved {
  if (typeof value !== "object" || value === null) return false;
  const { orderId, deposit, token, deposited, fee, payouts, session } = value as Partial<Record<keyof Saved, unknown>>;
  return [orderId, deposited, fee].every((part) => typeof part === "string") && (deposit === null || typeof deposit === "string")
    && (token === "USDT" || token === "USDC") && Array.isArray(payouts) && payouts.every((hash) => typeof hash === "string")
    && typeof session === "object" && session !== null && "sessionId" in session && "secretKey" in session
    && typeof session.sessionId === "string" && typeof session.secretKey === "string";
}

/** The account's own order. An unfinished one comes first. */
export function loadRun(account: string): Run | null {
  const key = keyOf(account);
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? sessionStorage.getItem(key) ?? "null");
    return isSaved(saved) ? { ...saved, from: account, session: { sessionId: saved.session.sessionId, secretKey: hexToBytes(saved.session.secretKey) } } : null;
  } catch {
    return null;
  }
}

/** Whether this browser still follows an order, of any account. */
export function hasRun(): boolean {
  try {
    return Object.keys(localStorage).some((key) => key.startsWith(KEY));
  } catch {
    return false;
  }
}

/** Calls back when another tab changes the account's order. */
export function watchRun(account: string, onChange: (run: Run | null) => void) {
  const changed = ({ key }: StorageEvent) => { if (key === keyOf(account)) onChange(loadRun(account)); };
  addEventListener("storage", changed);
  return () => removeEventListener("storage", changed);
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
