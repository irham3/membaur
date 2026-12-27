import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { reducedMotion } from "./layer.ts";

gsap.registerPlugin(ScrollTrigger);

let lenis: Lenis | null = null;

/** One frame loop moves the page and everything tied to it. */
export function smoothScroll(main: HTMLElement) {
  const smooth = lenis = reducedMotion() ? null : new Lenis({ autoRaf: false, anchors: true });
  const tick = (seconds: number) => smooth?.raf(seconds * 1000);
  smooth?.on("scroll", ScrollTrigger.update);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);
  // Rows, the send log and lazy parts change the page height after load.
  const grown = new ResizeObserver(() => ScrollTrigger.refresh());
  grown.observe(main);
  return () => {
    grown.disconnect();
    gsap.ticker.remove(tick);
    smooth?.destroy();
    lenis = null;
  };
}

export function scrollToY(y: number) {
  if (lenis) lenis.scrollTo(y, { duration: 1.1 });
  else scrollTo(0, y);
}
