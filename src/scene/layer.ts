import gsap from "gsap";
import { Flat } from "./Flat.ts";
import type { Painter } from "./painter.ts";
import type { Print } from "./paths.ts";

const FRAME = 0.03;
/** Loading starts this far before a patch scrolls into view. */
const AHEAD = "900px";

export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

let paused = false;
export const setPaused = (value: boolean) => { paused = value; };

const canvas = (host: HTMLElement, name: string) => {
  const made = document.createElement("canvas");
  made.className = name;
  host.append(made);
  return made;
};

/**
 * One patch of snow on the page. The flat drawing is there at once; the lit one takes over when it is compiled,
 * and hands back if the browser takes its context away.
 */
export class Layer {
  private readonly flat: Flat;
  private painter: Painter;
  private lit: Painter | undefined;
  private readonly still = reducedMotion();
  private readonly watchers: IntersectionObserver[];
  private seen = false;
  private dirty = true;
  private closed = false;
  private clock = 0;
  private last = 0;
  private box: Parameters<Painter["resize"]> = [1, 1];
  private disc: Parameters<Painter["plate"]> = [0, 0, 0];
  private smooth: Parameters<Painter["calm"]> = [-9999, -9999, 1, 1];
  private prints: Print[] = [];
  private readonly host: HTMLElement;

  constructor(host: HTMLElement, seed: number) {
    this.host = host;
    this.flat = this.painter = new Flat(canvas(host, "flat"));
    const near = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      near.disconnect();
      this.light(seed).catch(() => { /* No WebGL here: the flat drawing stays. */ });
    }, { rootMargin: AHEAD });
    const visible = new IntersectionObserver(([entry]) => {
      this.seen = entry?.isIntersecting ?? false;
      this.dirty = true;
    });
    this.watchers = [near, visible];
    this.watchers.forEach((watcher) => watcher.observe(host));
    gsap.ticker.add(this.tick);
  }

  resize(...box: Parameters<Painter["resize"]>) { this.box = box; this.painter.resize(...box); this.dirty = true; }
  plate(...disc: Parameters<Painter["plate"]>) { this.disc = disc; this.painter.plate(...disc); this.dirty = true; }
  calm(...area: Parameters<Painter["calm"]>) { this.smooth = area; this.painter.calm(...area); this.dirty = true; }
  set(prints: Print[]) {
    const [width, height] = this.box;
    this.prints = prints.filter((p) => p.x > -20 && p.y > -20 && p.x < width + 20 && p.y < height + 20);
    this.painter.set(this.prints);
    this.dirty = true;
  }

  dispose() {
    this.closed = true;
    gsap.ticker.remove(this.tick);
    this.watchers.forEach((watcher) => watcher.disconnect());
    this.lit?.dispose();
    this.host.replaceChildren();
  }

  private async light(seed: number) {
    const { Snow } = await import("./Snow.ts");
    if (this.closed) return;
    const top = canvas(this.host, "lit"), snow = new Snow(top, seed);
    this.lit = snow;
    top.addEventListener("webglcontextlost", () => {
      top.classList.remove("ready");
      this.use(this.flat);
    });
    await snow.compile();
    if (this.closed) return;
    this.use(snow);
    snow.draw(this.clock);
    top.classList.add("ready");
  }

  private use(painter: Painter) {
    this.painter = painter;
    painter.resize(...this.box);
    painter.plate(...this.disc);
    painter.calm(...this.smooth);
    painter.set(this.prints);
    this.dirty = true;
  }

  private readonly tick = (seconds: number) => {
    if (seconds - this.last < FRAME) return;
    const moving = !paused && !this.still && this.painter !== this.flat;
    if (moving) this.clock += Math.min(0.1, seconds - this.last);
    this.last = seconds;
    if (!this.seen || !(this.dirty || moving)) return;
    this.painter.draw(this.clock);
    this.dirty = false;
  };
}
