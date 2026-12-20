import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Token } from "../lib/sqd.ts";

const VIEWS = [
  { id: "plain", label: "Plain transfer" },
  { id: "pool", label: "Through the pool" },
] as const;

type Props = { token: Token; amount: number; lookalikes: number };

/** What someone reading the chain learns about the same payment, both ways. */
export function Observer({ token, amount, lookalikes }: Props) {
  const [view, setView] = useState<(typeof VIEWS)[number]["id"]>("plain");
  const sum = `${amount.toLocaleString("en-US", { maximumFractionDigits: 6 })} ${token}`;
  const entries = view === "plain" ? [["Your wallet", "Supplier"]] : [["Your wallet", "Hinkal pool"], ["Hinkal pool", "Supplier"]];
  const verdict =
    view === "plain"
      ? "They know you paid this supplier, and how much."
      : lookalikes === 0
        ? "Two separate entries, but no past withdrawal is this size, so the amount still pairs them."
        : `Two separate entries. ${lookalikes} past ${lookalikes === 1 ? "withdrawal is" : "withdrawals are"} about this size, so the pairing is less certain.`;

  return (
    <section className="observer" aria-labelledby="observer-title">
      <div className="wrap">
        <div>
          <h2 id="observer-title">What an onlooker reads</h2>
          <p className="note">The names are examples. The amount and count follow your payment.</p>
          <div className="examples" role="group" aria-label="How the payment is made">
            {VIEWS.map((v) => (
              <button key={v.id} type="button" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
                {v.label}
              </button>
            ))}
          </div>
        </div>
        <div aria-live="polite">
          <ul className="entries">
            <AnimatePresence initial={false} mode="popLayout">
              {entries.map(([from, to]) => (
                <motion.li key={`${from}-${to}`} layout initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }}>
                  <span>{from}</span>
                  <span aria-label="to">→</span>
                  <span>{to}</span>
                  <b>{sum}</b>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
          <p className="verdict-line">{verdict}</p>
        </div>
      </div>
    </section>
  );
}
