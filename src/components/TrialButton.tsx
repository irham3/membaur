import type { Token } from "../lib/sqd.ts";

export const TRIAL_AMOUNT = "3";

export function TrialButton({ token, disabled, onTrial }: { token: Token; disabled?: boolean; onTrial: (amount: string) => void }) {
  return <button type="button" className="btn light" onClick={() => onTrial(TRIAL_AMOUNT)} disabled={disabled}>Set up a {TRIAL_AMOUNT} {token} trial</button>;
}
