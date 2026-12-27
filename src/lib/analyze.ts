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

/** The shortest number an observer would read as the same money, so a piece is 47.3 and not 47.312904. */
function plain(amount: number): number {
  for (let digits = 1; digits < 8; digits++) {
    const short = Number(amount.toPrecision(digits));
    if (alike(short, amount)) return short;
  }
  return round(amount);
}

type Option = { pieces: number[]; alone: number; least: number };

const better = (a: Option, b: Option) => a.alone - b.alone || b.least - a.least || a.pieces.length - b.pieces.length;

/** Breaks one amount into sizes the pool has really paid, as far as they exist, keeping the exact total. */
export function split(flows: Flow[], token: Token, amount: number, maxPieces = 4): number[] {
  const paid = flows.filter((f) => f.token === token && f.dir === "out").map((f) => f.amount);
  const counts = new Map<number, number>();
  const count = (value: number) => {
    const known = counts.get(value) ?? paid.filter((other) => alike(other, value)).length;
    counts.set(value, known);
    return known;
  };
  // A piece close to the total would point back to the deposit by itself.
  const fits = (value: number) => value >= MIN_PIECE && value < amount * 0.75;
  const sizes = [...new Set([...COMMON, ...paid.map(plain)])].filter(fits).sort((a, b) => b - a);
  let best: Option = { pieces: [amount], alone: Infinity, least: 0 };
  const search = (pieces: number[], left: number, from: number) => {
    if (pieces.length && fits(left)) {
      const all = [...pieces, left], seen = all.map(count);
      const option = { pieces: all, alone: seen.filter((n) => n === 0).length, least: Math.min(...seen) };
      if (better(option, best) < 0) best = option;
    }
    if (pieces.length === maxPieces - 1) return;
    for (let i = from; i < sizes.length; i++) {
      const size = sizes[i] ?? 0;
      if (size <= left - MIN_PIECE) search([...pieces, size], round(left - size), i);
    }
  };
  search([], amount, 0);
  if (best.pieces.length > 1) return best.pieces;
  // Far above every known size: even parts.
  const part = round(Math.floor((amount / maxPieces) * 100) / 100);
  return [...Array.from({ length: maxPieces - 1 }, () => part), round(amount - part * (maxPieces - 1))];
}

/** Average number of pool transfers in a window of the given length: the traffic a delayed send can hide in. */
export function trafficPer(flows: Flow[], token: Token, seconds: number, spanSeconds: number): number {
  if (spanSeconds <= 0) return 0;
  return (flows.filter((f) => f.token === token).length * seconds) / spanSeconds;
}

export const round = (value: number) => Math.round(value * 1e6) / 1e6;
