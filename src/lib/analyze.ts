// Every number shown in the app is a count over real pool transfers. No anonymity score.
import type { Flow, Token } from "./sqd.ts";

export const MIN_PIECE = 1;
const DAY = 86400;
/** Hinkal's variable fee is at most 35 bps; two amounts within 0.6% read as the same money. */
const RELATIVE = 0.006;
const ABSOLUTE = 0.01;
const COMMON = [1000, 500, 250, 200, 100, 50, 25, 20, 10, 5, 2, 1];

export const alike = (a: number, b: number) => Math.abs(a - b) <= Math.max(ABSOLUTE, b * RELATIVE);

/** Past pool transfers in one direction whose amount an observer could not tell apart from this one. */
export function lookalikes(flows: Flow[], token: Token, dir: Flow["dir"], amount: number): number {
  return flows.filter((f) => f.token === token && f.dir === dir && alike(f.amount, amount)).length;
}

/** Each withdrawal that an earlier deposit of the same size, within a day, points to, with the latest such deposit. */
export function matches(flows: Flow[]): Map<Flow, Flow> {
  const deposits = flows.filter((f) => f.dir === "in").sort((a, b) => b.t - a.t);
  const pairs = new Map<Flow, Flow>();
  for (const out of flows) {
    if (out.dir !== "out") continue;
    const source = deposits.find((d) => d.token === out.token && d.t <= out.t && out.t - d.t <= DAY && alike(out.amount, d.amount));
    if (source) pairs.set(out, source);
  }
  return pairs;
}

export type Verdict = "alone" | "thin" | "covered";
export const verdictFor = (count: number): Verdict => (count === 0 ? "alone" : count < 5 ? "thin" : "covered");

export type Report = {
  pieces: { amount: number; count: number; verdict: Verdict; equalsDeposit: boolean }[];
  total: number;
  depositLookalikes: number;
};

export function report(flows: Flow[], token: Token, amounts: number[]): Report {
  const total = round(amounts.reduce((sum, a) => sum + a, 0));
  return {
    total,
    depositLookalikes: lookalikes(flows, token, "in", total),
    pieces: amounts.map((amount) => {
      const count = lookalikes(flows, token, "out", amount);
      return { amount, count, verdict: verdictFor(count), equalsDeposit: alike(amount, total) };
    }),
  };
}

/** Breaks one amount into pieces the pool has seen often, keeping the exact total. */
export function split(flows: Flow[], token: Token, amount: number, maxPieces = 4): number[] {
  const seen = new Map(COMMON.map((value) => [value, lookalikes(flows, token, "out", value)]));
  const pieces: number[] = [];
  let left = amount;
  while (pieces.length < maxPieces - 1) {
    // Never take the whole remainder: a single piece equal to the total is the easiest thing to trace.
    const fits = COMMON.filter((value) => value <= left - MIN_PIECE && value < amount * 0.75);
    const best = fits.sort((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0) || b - a);
    const useful = best.find((value) => (seen.get(value) ?? 0) > 0 && value >= left / maxPieces) ?? best.sort((a, b) => b - a)[0];
    if (useful === undefined) break;
    pieces.push(useful);
    left = round(left - useful);
  }
  return [...pieces, left];
}

/** Average number of pool transfers in a window of the given length: the traffic a delayed send can hide in. */
export function trafficPer(flows: Flow[], token: Token, seconds: number, spanSeconds: number): number {
  if (spanSeconds <= 0) return 0;
  return (flows.filter((f) => f.token === token).length * seconds) / spanSeconds;
}

export const round = (value: number) => Math.round(value * 1e6) / 1e6;
