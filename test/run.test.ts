import { beforeEach, expect, test, vi } from "vitest";
import { hasRun, loadRun, saveRun, type Run } from "../src/lib/run.ts";

const A = `0x${"aB".repeat(20)}`, B = `0x${"1".repeat(40)}`;
const run = (from: string, orderId: string): Run => ({
  from, orderId, deposit: null, token: "USDT", deposited: "3.02", fee: "0.02", payouts: [], session: { sessionId: "s", secretKey: new Uint8Array(32).fill(7) },
});

beforeEach(() => {
  const kept: Record<string, unknown> = {};
  Object.defineProperties(kept, {
    getItem: { value: (key: string) => kept[key] ?? null },
    setItem: { value: (key: string, text: string) => { kept[key] = text; } },
    removeItem: { value: (key: string) => { Reflect.deleteProperty(kept, key); } },
  });
  vi.stubGlobal("sessionStorage", kept);
});

test("an order is found again when the wallet writes its address in another letter case", () => {
  saveRun(A, run(A, "first"));
  expect(loadRun(A.toLowerCase())?.orderId).toBe("first");
});

test("an order of one account is neither shown to nor replaced by another", () => {
  saveRun(A, run(A, "first"));
  expect(loadRun(B)).toBeNull();
  saveRun(B, run(B, "second"));
  expect(loadRun(A)?.orderId).toBe("first");
  saveRun(B, null);
  expect(hasRun()).toBe(true);
});
