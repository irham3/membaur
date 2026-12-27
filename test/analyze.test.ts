import { describe, expect, it } from "vitest";
import { report, split, matches } from "../src/lib/analyze.ts";
import type { Flow } from "../src/lib/sqd.ts";

const flow = (dir: Flow["dir"], amount: number, t = 0): Flow => ({ t, dir, amount, token: "USDT", tx: `${dir}${amount}${t}` });

describe("analyze", () => {
  it("flags a withdrawal that follows a same-size deposit, not one a day later or of another size", () => {
    const flows = [flow("in", 100, 0), flow("out", 99.8, 60), flow("out", 100, 90_000), flow("out", 70, 60)];
    expect([...matches(flows).keys()].map((f) => f.amount)).toEqual([99.8]);
  });

  it("counts look-alikes and marks a single payment as equal to its deposit", () => {
    const flows = [flow("out", 50), flow("out", 50.1), flow("in", 137.42)];
    expect(report(flows, "USDT", [137.42]).pieces[0]).toMatchObject({ count: 0, verdict: "alone", equalsDeposit: true });
    expect(report(flows, "USDT", [50, 87.42]).pieces[0]).toMatchObject({ count: 2, verdict: "thin", equalsDeposit: false });
  });

  it("splits into sizes the pool has paid, not into round numbers nobody was paid", () => {
    const flows = [flow("out", 52.1), flow("out", 30.48), flow("out", 2.94), flow("in", 100)];
    expect(report(flows, "USDT", split(flows, "USDT", 137.42)).pieces.every((piece) => piece.count > 0)).toBe(true);
  });

  it("splits into common amounts and keeps the exact total", () => {
    for (const amount of [137.42, 100, 5, 2.5, 4999.99, 99_999]) {
      const pieces = split([flow("out", 100), flow("out", 25)], "USDT", amount);
      expect(Math.round(pieces.reduce((a, b) => a + b, 0) * 1e6)).toBe(Math.round(amount * 1e6));
      expect(pieces.length).toBeLessThanOrEqual(4);
      expect(Math.min(...pieces)).toBeGreaterThanOrEqual(1);
    }
  });
});
