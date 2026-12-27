// What the visitor typed, kept in this tab so a reload or a trip to another page does not clear the form.
import type { Source } from "../components/Arrival.tsx";
import type { Mode } from "../components/Share.tsx";
import { WINDOWS } from "./plan.ts";
import type { Token } from "./sqd.ts";

/** `linked` holds the addresses that came from a link or a saved plan. They still need the payer's tick after a reload. */
export type Draft = { mode: Mode; token: Token; windowSeconds: number; rows: { address: string; amount: string }[]; linked: string[]; source: Source | null };

const KEY = "membaur-draft";

const isText = (value: unknown): value is string => typeof value === "string";
const isRow = (row: unknown) => typeof row === "object" && row !== null && "address" in row && "amount" in row && isText(row.address) && isText(row.amount);

function isDraft(value: unknown): value is Draft {
  if (typeof value !== "object" || value === null) return false;
  const { mode, token, windowSeconds, rows, linked } = value as Partial<Record<keyof Draft, unknown>>;
  return (mode === "pay" || mode === "ask") && (token === "USDT" || token === "USDC") && WINDOWS.some((option) => option.value === windowSeconds)
    && Array.isArray(rows) && rows.length > 0 && rows.every(isRow) && Array.isArray(linked) && linked.every(isText);
}

export function loadDraft(): Draft | null {
  try {
    const draft: unknown = JSON.parse(sessionStorage.getItem(KEY) ?? "null");
    return isDraft(draft) ? draft : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: Draft) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(draft));
  } catch {
    // Storage can be blocked. Only the memory of a reload is lost.
  }
}
