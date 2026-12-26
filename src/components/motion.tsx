import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

const EASE = [0.22, 0.8, 0.2, 1] as const;

/** Comes up once, when it scrolls into view. */
export function Rise({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <motion.div className={className} initial={{ opacity: 0, y: 26 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }} transition={{ duration: 0.7, ease: EASE }}>
      {children}
    </motion.div>
  );
}

/** Replaces its content with a short fade both ways whenever `id` changes. */
export function Swap({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={id} className={className} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16, ease: EASE }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}
