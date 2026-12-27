import { expect, test } from "vitest";
import { cleanAmount } from "../src/lib/format.ts";

test("an amount never grows because of a stray or pasted mark", () => {
  const cases = { "1,5": "1.5", "1.1.": "1.1", "1.1.1": "1.1", "1,000.50": "1000.50", "1.000,50": "1000.50", "1,000,000": "1000000", "0.1234567": "0.123456", "-4 USDT": "4", ".5": ".5", abc: "" };
  for (const [typed, kept] of Object.entries(cases)) expect(cleanAmount(typed), typed).toBe(kept);
});
