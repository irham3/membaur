import { useEffect, useRef } from "react";
import { EndField } from "../scene/EndField.ts";
import { BnbChainLogo, HinkalLogo } from "./logos.tsx";
import { Rise } from "./motion.tsx";

export function End({ app }: { app: string }) {
  const section = useRef<HTMLElement>(null), snow = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!section.current || !snow.current) return;
    const field = new EndField(section.current, snow.current);
    return () => field.dispose();
  }, []);
  return (
    <section ref={section} className="end snowy">
      <div ref={snow} className="snow" aria-hidden="true" />
      <Rise className="wrap">
        <h2>See where your amount would lead</h2>
        <a className="btn dark" href={app}>Open the app</a>
      </Rise>
      <footer>
        <span>Built on <BnbChainLogo /></span>
        <span>Uses <HinkalLogo /></span>
        <a href="docs.html">Docs</a>
        <a href="#limits">Limits</a>
        <a href="https://github.com/irham3/membaur">Code</a>
        <a href="https://github.com/irham3/membaur/blob/main/THREAT-MODEL.md">Threat model</a>
        <small>Logos belong to their owners, who do not endorse Membaur</small>
      </footer>
    </section>
  );
}
