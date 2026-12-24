import { useEffect, useRef, type ReactNode } from "react";
import type { AnchorName, Scene } from "../scene/Scene.ts";
import { BnbChainSymbol, HinkalLogo } from "./logos.tsx";
import { POLES } from "../scene/scale.ts";

function Pin({ scene, at, className, children }: { scene: Scene; at: AnchorName; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => (ref.current ? scene.anchor(ref.current, at) : undefined), [scene, at]);
  return <div ref={ref} className={`pin ${className}`}><span>{children}</span></div>;
}

type Props = { scene: Scene; stage: number; token: string; payouts: number; poolGone: boolean };

/** The names painted on the scene: who pays, the pool, who gets paid, and the amount on each pole. */
export function Pins({ scene, stage, token, payouts, poolGone }: Props) {
  const onScale = stage === 0 || stage === 3;
  const atPool = stage === 1 || stage === 2;
  // The pair on show belongs to somebody else, so it must not be called yours.
  const [payer, payee] = stage === 1 ? ["A wallet", "Who got paid"] : ["You", "Who you pay"];
  return (
    <>
      <div className={`overlay${onScale ? "" : " away"}`} aria-hidden="true">
        {POLES.map((power, i) => (
          <Pin key={power} scene={scene} at={`stake${power}`} className="stake">
            {(10 ** power).toLocaleString("en-US")}{i === POLES.length - 1 && <small>{token}</small>}
          </Pin>
        ))}
        <Pin scene={scene} at="you" className="place">You</Pin>
        {payouts > 0 && <Pin scene={scene} at="trails" className="place chain"><BnbChainSymbol />{payouts} real payouts<b> on BNB Chain</b></Pin>}
        <Pin scene={scene} at="roof" className="place"><HinkalLogo /> pool</Pin>
      </div>
      <div className={`overlay${atPool ? "" : " away"}`} aria-hidden="true">
        <Pin scene={scene} at="you" className="place">{payer}</Pin>
        <Pin scene={scene} at="payee" className="place">{payee}</Pin>
        <Pin scene={scene} at="pool" className={`place${poolGone ? " gone" : ""}`}><HinkalLogo /> pool</Pin>
      </div>
    </>
  );
}
