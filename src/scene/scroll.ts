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

/** Goes straight to the plan. Waits for the fonts, and for the frame in which new content and the pinned section above have their height. */
export function scrollToPlan() {
  let frame = 0, cancelled = false;
  const jump = () => {
    if (cancelled) return;
    frame = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      lenis?.resize();
      document.getElementById("plan")?.scrollIntoView({ behavior: "instant" });
    });
  };
  void document.fonts.ready.then(() => { frame = requestAnimationFrame(jump); });
  return () => {
    cancelled = true;
    cancelAnimationFrame(frame);
  };
}
