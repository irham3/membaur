import type { Report } from "./analyze.ts";
import type { Freshness } from "../useFlows.ts";
import { date, money, time } from "./format.ts";

export type Answer = { title: string; reason: string };

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const named = (pieces: Report["pieces"]) => list([...new Set(pieces.map((piece) => money(piece.amount)))]);

const FRESHNESS: Record<Freshness, string> = {
  loading: "", "topping-up": "Reading newer blocks", current: "Read again every 5 minutes", snapshot: "The archive did not answer, trying again every minute",
};

/** How old the pool data on screen is. */
export const freshLine = (toTime: number, freshness: Freshness) => `Data up to ${date(toTime)}, ${time(toTime)} UTC. ${FRESHNESS[freshness]}`;

/** The answer first, then the count behind it. */
export function answer({ pieces }: Report, payouts: number): Answer {
  const [only] = pieces;
  if (!only) return { title: "Type an amount", reason: "The snow shows where it would lead" };
  if (pieces.length === 1) {
    const sum = money(only.amount);
    if (only.verdict === "alone") return { title: "Easy to link to you", reason: `None of ${payouts} past payouts was this size, so ${sum} coming out points back to ${sum} going in` };
    if (only.verdict === "thin") return { title: "Still easy to link to you", reason: `Only ${only.count} of ${payouts} past payouts ${only.count === 1 ? "was" : "were"} this size` };
    return { title: "Hard to link by amount", reason: `${only.count} of ${payouts} past payouts were this size, so size alone does not point to yours` };
  }
  const alone = pieces.filter((piece) => piece.count === 0), known = pieces.filter((piece) => piece.count > 0);
  if (!known.length) return { title: "Splitting does not help yet", reason: `This pool has never paid ${named(alone)}. Try other sizes` };
  const company = `Others have been paid ${named(known)} from this pool`;
  if (!alone.length) {
    const least = Math.min(...pieces.map((piece) => piece.count));
    const title = pieces.some((piece) => piece.verdict === "thin") ? "Harder to link, not hidden" : "Hard to link by amount";
    return { title, reason: `This pool has paid ${named(known)} before, each at least ${least === 1 ? "once" : `${least} times`}` };
  }
  const title = alone.length === 1 ? "Better, but 1 piece still stands alone" : `Better, but ${alone.length} pieces still stand alone`;
  return { title, reason: `${company}. Nobody has been paid ${named(alone)}` };
}
