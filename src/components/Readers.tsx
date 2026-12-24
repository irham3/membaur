import { AnimatePresence, motion } from "motion/react";
import { HinkalLogo } from "./logos.tsx";
import { READERS, type Reader } from "./readers.ts";
import { REVEAL } from "./reveal.ts";

export function Readers({ reader, onReader }: { reader: Reader; onReader: (reader: Reader) => void }) {
  return (
    <section id="reader" data-stage className="panel post">
      <div className="text" data-rise>
        <h2>Who can see your payment</h2>
        <div className="signpost" role="group" aria-label="Compare">
          {(Object.keys(READERS) as Reader[]).map((key) => (
            <button key={key} type="button" className="arrow" aria-pressed={reader === key} onClick={() => onReader(key)}>
              {key === "hinkal" ? <>What <HinkalLogo /> sees</> : READERS[key].sign}
            </button>
          ))}
        </div>
        <div className="reading" aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={reader} {...REVEAL}>
              <h3>{READERS[reader].title}</h3>
              <p>{READERS[reader].text}</p>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
