// A plan as text. It travels after the # of a link, which browsers do not send to a server, or stays in this browser.
// Anyone can write such a link, so reading one accepts only what this file could have written.
import { round } from "./analyze.ts";
import type { Token } from "./sqd.ts";

const KEY = "membaur-plan";
const MAX_LENGTH = 1200;
const AMOUNT = /^\d{1,9}(\.\d{1,6})?$/;
const ADDRESS = /^0x[0-9a-fA-F]{40}$/;

export const MAX_PAYMENTS = 10;
export const MIN_AMOUNT = 0.01;
export const WINDOWS = [{ value: 0, label: "Right away" }, { value: 3600, label: "1 hour" }, { value: 21600, label: "6 hours" }, { value: 86400, label: "1 day" }] as const;

/** An empty address means the payer still has to fill it in. */
export type Plan = { token: Token; windowSeconds: number; payments: { address: string; amount: number }[] };

export const looksLikeAddress = (text: string) => ADDRESS.test(text);

function validPayment({ address, amount }: Plan["payments"][number]) {
  return amount >= MIN_AMOUNT && (address === "" || looksLikeAddress(address));
}

/** Null when the plan is not finished enough to share. */
export function writePlan({ token, windowSeconds, payments }: Plan): string | null {
  if (!payments.length || payments.length > MAX_PAYMENTS || !payments.every(validPayment)) return null;
  const parts = [`pay=${token}`, ...payments.map(({ address, amount }) => `to=${round(amount)}-${address}`)];
  if (windowSeconds) parts.push(`within=${windowSeconds}`);
  return parts.join("&");
}

/** Null for text that is no plan at all, "damaged" for one that cannot be trusted to mean what its sender meant. */
export function readPlan(text: string): Plan | "damaged" | null {
  const body = text.replace(/^#/, "");
  if (!body.startsWith("pay=")) return null;
  if (body.length > MAX_LENGTH) return "damaged";
  const fields = new URLSearchParams(body), token = fields.get("pay"), windowSeconds = Number(fields.get("within") ?? 0);
  if (token !== "USDT" && token !== "USDC") return "damaged";
  if (!WINDOWS.some(({ value }) => value === windowSeconds)) return "damaged";
  const payments = fields.getAll("to").map((entry) => {
    const [amount = "", address = "", ...rest] = entry.split("-");
    return { address, amount: AMOUNT.test(amount) && !rest.length ? Number(amount) : 0 };
  });
  const plan: Plan = { token, windowSeconds, payments };
  return writePlan(plan) ? plan : "damaged";
}

/** Where a link into the old one-page site now lives, or null. The plan moved to the app, and links to it are in use. */
export const movedTo = (hash: string) => (hash === "#plan" ? "app" : hash.startsWith("#pay=") ? `app${hash}` : null);

export function loadSaved(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** False when the browser blocks storage. */
export function saveText(text: string | null): boolean {
  try {
    if (text === null) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, text);
    return true;
  } catch {
    return false;
  }
}
