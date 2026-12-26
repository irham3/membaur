import { money } from "../lib/format.ts";
import { Layer, reducedMotion } from "./layer.ts";
import { curve, rng, walk, type Point, type Print } from "./paths.ts";
import { HINKAL, tag } from "./tags.ts";

type Parts = { stage: HTMLElement; snow: HTMLElement; tags: HTMLElement; onStep: (step: number) => void };
type Shape = { phone: boolean; small: boolean; top: number; width: number; height: number; radius: number; centre: Point; you: Point; them: Point; foot: number };

export const STEPS = 4;
const OTHERS = 9;

/** One payment sent four ways, drawn as far as the page has been scrolled. */
export class RouteField {
  private readonly parts: Parts;
  private readonly layer: Layer;
  private readonly still = reducedMotion();
  private readonly watcher: ResizeObserver;
  private pieces: number[] = [];
  private shape: Shape;
  private others: Print[][] = [];
  private progress = 0;
  private step = -1;
  private labelled = "";

  constructor(parts: Parts) {
    this.parts = parts;
    this.layer = new Layer(parts.snow, 900);
    this.shape = this.measure();
    this.watcher = new ResizeObserver(() => this.layout());
    this.watcher.observe(parts.stage);
  }

  setPieces(pieces: number[]) {
    this.pieces = pieces;
    this.labelled = "";
    this.scroll(this.progress);
  }

  dispose() {
    this.watcher.disconnect();
    this.layer.dispose();
    this.parts.tags.replaceChildren();
  }

  private measure(): Shape {
    const { clientWidth: full, clientHeight: tall } = this.parts.stage, phone = full < 700, small = tall < 480;
    const left = phone ? 26 : small ? 300 : 460, right = full - (phone ? 26 : small ? 24 : 60);
    const top = phone ? 250 : small ? 14 : 30, bottom = tall - (phone ? 266 : small ? 178 : 330);
    const width = right - left, height = bottom - top;
    return {
      phone, small, top, width, height, radius: phone ? Math.min(40, height * 0.2) : small ? 32 : Math.min(84, height * 0.23),
      centre: [left + width * 0.47, top + height * 0.5], you: [left + width * 0.06, top + height * 0.74], them: [right - width * 0.1, top + height * 0.55],
      foot: phone ? 5.4 : small ? 5 : 8.4,
    };
  }

  private layout() {
    const { clientWidth: full, clientHeight: tall } = this.parts.stage;
    const { centre: [x, y], radius, width, foot, phone } = this.shape = this.measure(), random = rng(77);
    this.layer.resize(full, tall);
    this.layer.plate(x, y, radius);
    this.layer.calm(phone ? full / 2 : 200, phone ? 100 : tall * 0.4, phone ? full : 330, phone ? 160 : tall * 0.62);
    this.others = Array.from({ length: OTHERS }, (_, i) => {
      const angle = (-64 + i * 19 + random() * 8) * (Math.PI / 180), at = (a: number, d: number): Point => [x + Math.cos(a) * d, y + Math.sin(a) * d];
      return walk(curve([at(angle, radius + 6), at(angle + 0.1, width * 0.3), at(angle, full)], 80), { size: foot * 0.95, step: foot * 2.4, seed: 40 + i });
    });
    this.labelled = "";
    this.scroll(this.progress);
  }

  scroll(progress: number) {
    this.progress = progress;
    const at = Math.min(STEPS - 0.001, progress * STEPS), step = Math.floor(at), done = this.still ? 1 : Math.min(1, (at - step) / 0.62);
    const { phone, top } = this.shape, prints = [...this.yours(step, done), ...this.past(step, done)];
    this.layer.set(phone ? prints.filter((print) => print.y > top - 6) : prints);
    this.label(step, done);
    if (step !== this.step) this.parts.onStep((this.step = step));
  }

  private spread(i: number) { return -0.62 + (1.42 * i) / Math.max(1, this.pieces.length - 1); }

  private yours(step: number, done: number): Print[] {
    const { centre: [x, y], radius, you, them, foot, width, height, phone } = this.shape, look = { size: foot * 1.2, step: foot * 2.9, red: 1 };
    const leave = (angle: number): Point => [x + Math.cos(angle) * (radius + 7), y + Math.sin(angle) * (radius + 7)];
    if (step === 0) {
      return walk(curve([you, [x - radius * 0.7, y + radius + height * 0.15], [x + radius * 1.2, y + radius + height * 0.1], [them[0] - 26, them[1] + 6]]), { ...look, to: done });
    }
    const door: Point = [x - radius * 0.93 - 6, y + radius * 0.42];
    const prints = walk(curve([you, [(you[0] + door[0]) / 2, you[1] - 6], door]), { ...look, to: step === 1 ? Math.min(1, done * 2) : 1 });
    if (step === 1) {
      return [...prints, ...walk(curve([leave(0.12), [(x + radius + them[0]) / 2, y + height * 0.1], [them[0] - 26, them[1]]]), { ...look, to: Math.max(0, done * 2 - 1), seed: 3 })];
    }
    const pieces = this.pieces.flatMap((_, i) => {
      const angle = this.spread(i), lane = them[1] + (i - (this.pieces.length - 1) / 2) * foot * 1.5;
      // Spread over a day, the pieces set off one after another.
      const to = step === 2 ? done : Math.max(0, Math.min(1, (done - i * 0.18) / 0.4));
      return walk(curve([leave(angle), [x + radius + width * (phone ? 0.14 : 0.16), y + Math.sin(angle) * height * 0.42], [them[0] - 28, lane]]), { ...look, to, seed: 5 + i });
    });
    return [...prints, ...pieces];
  }

  private past(step: number, done: number): Print[] {
    if (step < 2) return [];
    return this.others.flatMap((trail, i) => {
      const walked = i % 4 === 1 ? 1 : step === 2 ? 0 : Math.max(0, Math.min(1, done * 1.8 - i * 0.1));
      return trail.slice(0, Math.round(trail.length * walked));
    });
  }

  private label(step: number, done: number) {
    const { centre: [x, y], radius, you, them, width, height, phone, small } = this.shape, named = step === 2 && done > 0.96 && !small;
    const key = String(named);
    if (key === this.labelled) return;
    this.labelled = key;
    const { tags } = this.parts;
    tags.replaceChildren();
    tag(tags, { kind: "logo", logo: HINKAL }, x, y).style.setProperty("--w", `${radius * 1.2}px`);
    tag(tags, { kind: "yours", text: "You" }, you[0], you[1] + (phone ? 18 : 24));
    tag(tags, { kind: "yours", text: "Them" }, them[0] + (phone ? 6 : 16), them[1]);
    if (!named) return;
    this.pieces.forEach((amount, i) => {
      tag(tags, { text: money(amount) }, x + radius + width * (phone ? 0.16 : 0.2), y + Math.sin(this.spread(i)) * height * 0.42 + (i - 1.5) * 4 - (phone ? 0 : 14));
    });
  }
}
