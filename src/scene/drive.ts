import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import type { Scene, View, ViewName } from "./Scene.ts";

gsap.registerPlugin(ScrollTrigger);

const STAGES: ViewName[] = ["field", "cabin", "reader", "plan", "end"];

/** What the reader section shows. Tweened by the page, read on every frame. */
export type Reveal = { plain: number; roof: number; link: number; pair: number; snow: number };

type Parts = { main: HTMLElement; rail: HTMLElement; reveal: Reveal; onStage: (stage: number) => void };

/** One frame loop: the ticker moves the page, the scroll position steers the camera, the scene draws. */
export function drive(scene: Scene, { main, rail, reveal, onStage }: Parts) {
  const smooth = scene.reduced ? null : new Lenis({ autoRaf: false, anchors: true });
  smooth?.on("scroll", ScrollTrigger.update);

  let wanted = 0, at = 0, shown = 0, started = 0, covered = false;
  const progress = STAGES.map(() => 0);
  const follow = (i: number) => (self: ScrollTrigger) => {
    progress[i] = self.progress;
    wanted = progress.reduce((sum, p) => sum + p, 0);
  };
  const triggers = [...main.querySelectorAll<HTMLElement>("[data-stage]")].slice(1).map((trigger, i) =>
    ScrollTrigger.create({ trigger, start: "top 88%", end: "top 12%", onUpdate: follow(i), onRefresh: follow(i) }),
  );
  const cover = main.querySelector("[data-cover]");
  if (cover) triggers.push(ScrollTrigger.create({ trigger: cover, start: "top top", end: "bottom bottom", onToggle: (self) => { covered = self.isActive; } }));

  let targets = STAGES.map((name) => scene.target(name));
  const tick = (seconds: number) => {
    smooth?.raf(seconds * 1000);
    if (document.hidden || covered) return;
    started ||= seconds;
    at = scene.reduced || Math.abs(wanted - at) < 0.0005 ? wanted : at + (wanted - at) * 0.14;
    const low = Math.min(STAGES.length - 2, Math.floor(at)), raw = at - low, mix = raw * raw * (3 - 2 * raw);
    const from = targets[low], to = targets[low + 1];
    if (from && to) for (const key of Object.keys(from) as (keyof View)[]) scene.view[key] = from[key] + (to[key] - from[key]) * mix;
    const intro = scene.reduced ? 1 : Math.min(1, (seconds - started) / 2.2);
    scene.view.y += (1 - intro) ** 3 * 7;
    scene.view.z += (1 - intro) ** 3 * 6;

    const near = (index: number) => Math.max(0, 1 - Math.abs(at - index));
    const cabin = Math.min(1, near(1) + near(2)), field = Math.max(0, 1 - cabin * 1.6);
    const look = Math.max(0, Math.min(1, near(2) * 1.4 - 0.2));
    Object.assign(scene.state, {
      field,
      pair: Math.max(0, cabin * 1.6 - 0.6) * (1 - look * (1 - reveal.pair)),
      plain: look * reveal.plain,
      roof: look * reveal.roof,
      link: look * reveal.link,
      snowfall: 0.3 + near(3) * (reveal.snow - 0.3),
    });
    scene.render(seconds);
    const box = scene.rail();
    rail.style.transform = `translate(${box.left}px, ${box.y}px)`;
    rail.style.width = `${box.width}px`;
    const nearest = Math.round(at);
    if (nearest !== shown) onStage((shown = nearest));
  };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  const resize = () => {
    scene.measure();
    targets = STAGES.map((name) => scene.target(name));
  };
  addEventListener("resize", resize);
  // Rows, the send log and lazy parts change the page height after load.
  const grown = new ResizeObserver(() => ScrollTrigger.refresh());
  grown.observe(main);

  return () => {
    grown.disconnect();
    removeEventListener("resize", resize);
    gsap.ticker.remove(tick);
    triggers.forEach((trigger) => trigger.kill());
    smooth?.destroy();
    rail.removeAttribute("style");
    scene.dispose();
  };
}
