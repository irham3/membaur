const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const clock = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });

export const date = (seconds: number) => day.format(seconds * 1000);
export const time = (seconds: number) => clock.format(seconds * 1000);
export const money = (amount: number) => amount.toLocaleString("en-US", { maximumFractionDigits: 4 });
export const cleanAmount = (text: string) => text.replace(",", ".").replace(/[^\d.]/g, "").slice(0, 9);

export function gap(seconds: number) {
  if (seconds < 1) return "in the same second";
  if (seconds < 90) return `${seconds} second${seconds === 1 ? "" : "s"} later`;
  if (seconds < 5400) return `${Math.round(seconds / 60)} minutes later`;
  return `${(seconds / 3600).toFixed(1).replace(".0", "")} hours later`;
}
