import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ReactLenis, useLenis, type LenisRef } from "lenis/react";
import { useEffect, useRef } from "react";

gsap.registerPlugin(ScrollTrigger);

function ScrollTriggerSync() {
  useLenis(() => ScrollTrigger.update());
  return null;
}

/** One frame loop: GSAP's ticker drives Lenis, so scrubbed timelines read the same scroll position. */
export function SmoothScroll() {
  const lenis = useRef<LenisRef>(null);
  useEffect(() => {
    const tick = (seconds: number) => lenis.current?.lenis?.raf(seconds * 1000);
    gsap.ticker.add(tick);
    return () => gsap.ticker.remove(tick);
  }, []);
  return (
    <ReactLenis root options={{ autoRaf: false, anchors: true }} ref={lenis}>
      <ScrollTriggerSync />
    </ReactLenis>
  );
}
