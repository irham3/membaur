const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export const date = (seconds: number) => day.format(seconds * 1000);
export const time = (seconds: number) => clock.format(seconds * 1000);
export const money = (amount: number) => amount.toLocaleString("en-US", { maximumFractionDigits: 4 });

// "1,000.50" and "1,000,000": groups of three behind one mark, then nothing or the other mark.
const GROUPED = /^\d{1,3}([.,])\d{3}(?:(?:\1\d{3})+|(?:\1\d{3})*(?!\1)[.,]\d+)$/;

/** Keeps a typed or pasted amount to what a payment can hold: one decimal mark, a point or a comma, and six decimals. */
export function cleanAmount(text: string) {
  const digits = text.replace(/[^\d.,]/g, ""), group = GROUPED.exec(digits)?.[1];
  const [whole = "", ...rest] = (group ? digits.replaceAll(group, "") : digits).split(/[.,]/);
  return rest.length ? `${whole.slice(0, 9)}.${(rest[0] ?? "").slice(0, 6)}` : whole.slice(0, 9);
}

export function gap(seconds: number) {
  if (seconds < 1) return "in the same second";
  if (seconds < 90) return `${seconds} second${seconds === 1 ? "" : "s"} later`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} minutes later`;
  return `${(seconds / 3600).toFixed(1).replace(".0", "")} hours later`;
}
