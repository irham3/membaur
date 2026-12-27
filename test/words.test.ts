import { expect, test } from "vitest";
import { report } from "../src/lib/analyze.ts";
import type { Flow } from "../src/lib/sqd.ts";
import { answer } from "../src/lib/words.ts";

const paid = (...amounts: number[]): Flow[] => amounts.map((amount, t) => ({ t, dir: "out", token: "USDT", amount, tx: `0x${t}` }));
const title = (flows: Flow[], amounts: number[]) => answer(report(flows, "USDT", amounts), flows.length).title;

test("the answer never sounds safer than the counts behind it", () => {
  const flows = paid(100, 10, 5, 5, 5, 5, 5);
  expect(title(flows, [137.42])).toBe("Easy to link to you");
  expect(title(flows, [100])).toBe("Still easy to link to you");
  expect(title(flows, [5])).toBe("Hard to link by amount");
  expect(title(flows, [100, 10, 27.42])).toBe("Better, but 1 piece still stands alone");
  expect(title(flows, [33, 44])).toBe("Splitting does not help yet");
  expect(title(flows, [100, 10])).toBe("Harder to link, not hidden");
});
