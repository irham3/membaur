import type { Report } from "./analyze.ts";
import { money } from "./format.ts";

export type Answer = { title: string; reason: string };

const list = (items: string[]) => (items.length < 2 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);
const named = (pieces: Report["pieces"]) => list([...new Set(pieces.map((piece) => money(piece.amount)))]);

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
  if (!known.length) return { title: "No piece has company", reason: `Nobody has been paid ${named(alone)}. Try other sizes` };
  const company = `Others have been paid ${named(known)} from this pool`;
  if (!alone.length) return { title: "Every piece has company", reason: company };
  const title = alone.length === 1 ? "Better, but 1 piece still stands alone" : `Better, but ${alone.length} pieces still stand alone`;
  return { title, reason: `${company}. Nobody has been paid ${named(alone)}` };
}
