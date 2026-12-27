import { expect, test } from "vitest";
import { movedTo, readPlan, writePlan, type Plan } from "../src/lib/plan.ts";

const A = `0x${"aB".repeat(20)}`, B = `0x${"1".repeat(40)}`;

test("a plan survives the trip through a link", () => {
  const plan: Plan = { token: "USDC", windowSeconds: 3600, payments: [{ address: A, amount: 100 }, { address: B, amount: 37.42 }, { address: "", amount: 0.01 }] };
  expect(readPlan(`#${writePlan(plan)}`)).toEqual(plan);
});

test("a link that was cut or changed is refused, never half read", () => {
  expect(readPlan("#plan")).toBeNull();
  for (const text of [
    "pay=ETH&to=5-", "pay=USDT", `pay=USDT&to=5-${A.slice(0, -1)}`, `pay=USDT&to=-5-${A}`, `pay=USDT&to=1e9-${A}`, `pay=USDT&to=0-${A}`,
    `pay=USDT&to=5-${A}&to=x`, `pay=USDT&to=5-${A}-${B}`, "pay=USDT&to=5-javascript:alert(1)", `pay=USDT&to=5-${A}&within=7`, `pay=USDT${`&to=5-${A}`.repeat(11)}`,
  ]) expect(readPlan(text), text).toBe("damaged");
});

test("links to the old one-page site lead to the app with their plan", () => {
  expect(movedTo("#plan")).toBe("app");
  expect(movedTo(`#pay=USDT&to=3-${A}&within=3600`)).toBe(`app#pay=USDT&to=3-${A}&within=3600`);
  for (const hash of ["", "#how", "#order", "#planet", "#//evil.example"]) expect(movedTo(hash), hash).toBeNull();
});
