import gsap from "gsap";
import { lookalikes } from "../lib/analyze.ts";
import { money } from "../lib/format.ts";
import type { Flow, Token } from "../lib/sqd.ts";
import { Layer, reducedMotion } from "./layer.ts";
import { curve, rng, walk, type Point, type Print } from "./paths.ts";
import { amountAt, share } from "./scale.ts";
import { BNB, boxOf, HINKAL, move, tag, touch } from "./tags.ts";

export type HeroState = { flows: Flow[]; token: Token; amounts: number[]; others: boolean };
type Parts = { section: HTMLElement; snow: HTMLElement; tags: HTMLElement; copy: HTMLElement; ticket: HTMLElement; onAmount: (amount: string) => void };
type Shape = {
  width: number; height: number; phone: boolean; short: boolean; radius: number; centre: Point; from: Point;
  first: number; last: number; foot: number; ticketRight: number;
};
type End = { amount: number; nth: number; angle: number; reach: number };

const MAX_ENDS = 12;
const RADIANS = Math.PI / 180;

/** The first screen: every past payout leaves the plate at the angle of its amount, and yours is drawn in red. */
export class HeroField {
  private readonly parts: Parts;
  private readonly layer: Layer;
  private readonly still = reducedMotion();
  /** What the tweens move: how far your trail has walked, how red it is, how far past payouts have spread. */
  private readonly run = { walked: 0, red: 1, spread: 0 };
  private readonly watcher: ResizeObserver;
  private readonly tweens = new Map<string, gsap.core.Tween>();
  private state: HeroState = { flows: [], token: "USDT", amounts: [], others: false };
  private shape: Shape;
  private past: { print: Print; far: number }[] = [];
  private mine: { you?: HTMLElement; ends: HTMLElement[] } = { ends: [] };
  private dragging = false;
  private stopDrag = () => { /* Nothing is held yet. */ };
  private measured = "";

  constructor(parts: Parts) {
    this.parts = parts;
    this.layer = new Layer(parts.snow, 0);
    this.shape = this.measure();
    this.watcher = new ResizeObserver(() => this.layout());
    this.watcher.observe(parts.section);
    this.watcher.observe(parts.ticket);
  }

  update(next: HeroState) {
    const before = this.state;
    this.state = next;
    if (!next.flows.length) return;
    const arrived = !before.flows.length, swapped = before.token !== next.token;
    if (arrived) this.layout(true);
    else if (before.flows !== next.flows || swapped) this.tread();
    if (arrived || swapped) this.tween("spread", { from: arrived ? 0 : 0.1, to: 1, duration: arrived ? 1.5 : 1 });
    if (before.others !== next.others) this.tween("red", { from: this.run.red, to: next.others ? 0 : 1, duration: 0.6 });
    if (arrived) this.tween("walked", { from: 0, to: 1, duration: 1.9, delay: 0.5 });
    else if (before.amounts.join() !== next.amounts.join() && !this.dragging) this.tween("walked", { from: 0.5, to: 1, duration: 0.8 });
    this.label();
    this.draw();
  }

  dispose() {
    this.stopDrag();
    this.watcher.disconnect();
    this.tweens.forEach((tween) => tween.kill());
    this.layer.dispose();
    this.parts.tags.replaceChildren();
  }

  private tween(key: keyof typeof this.run, { from, to, duration, delay = 0 }: { from: number; to: number; duration: number; delay?: number }) {
    this.tweens.get(key)?.kill();
    this.run[key] = this.still ? to : from;
    if (!this.still) this.tweens.set(key, gsap.to(this.run, { [key]: to, duration, delay, ease: key === "walked" ? "power1.inOut" : "power2.out", onUpdate: () => this.draw() }));
  }

  private measure(): Shape {
    const { section, ticket } = this.parts, width = section.clientWidth, height = section.clientHeight;
    const phone = width < 700, short = height < 500, ticketRight = ticket.offsetLeft + ticket.offsetWidth;
    if (phone) {
      return { width, height, phone, short, ticketRight, radius: 50, centre: [width / 2, height - 268], from: [width / 2 - 6, ticket.offsetTop + ticket.offsetHeight + 34], first: -8, last: 188, foot: 6 };
    }
    return {
      width, height, phone, short, ticketRight, radius: short ? 44 : Math.min(108, height * 0.135),
      centre: [width * (short ? 0.72 : 0.69), height * (short ? 0.47 : 0.46)],
      from: [ticketRight + (short ? 26 : 46), ticket.offsetTop + ticket.offsetHeight * (short ? 0.34 : 0.28)],
      first: -46, last: 132, foot: short ? 5.6 : 8.6,
    };
  }

  private layout(force = false) {
    const shape = this.measure(), key = JSON.stringify(shape);
    if (!this.state.flows.length || (!force && key === this.measured)) return;
    const { copy } = this.parts, resized = shape.width !== this.shape.width || shape.height !== this.shape.height;
    this.measured = key;
    this.shape = shape;
    if (force || resized) this.layer.resize(shape.width, shape.height);
    this.layer.plate(...shape.centre, shape.radius);
    this.layer.calm(copy.offsetLeft + copy.offsetWidth * 0.4, copy.offsetTop + copy.offsetHeight * 0.5, copy.offsetWidth * 0.72, copy.offsetHeight);
    this.tread();
    this.label();
    this.draw();
  }

  private angle(amount: number) { return (this.shape.first + (this.shape.last - this.shape.first) * share(amount)) * RADIANS; }

  private at(angle: number, distance: number): Point {
    const [x, y] = this.shape.centre;
    return [x + Math.cos(angle) * distance, y + Math.sin(angle) * distance];
  }

  /** How far a label can go along an angle before it leaves the open snow. */
  private room(angle: number, pad: number) {
    const { width, height, phone, centre: [x, y], ticketRight } = this.shape, c = Math.cos(angle), s = Math.sin(angle);
    const across = c > 0 ? (width - pad - x) / c : (x - (phone ? pad : ticketRight + pad)) / Math.max(1e-6, -c);
    const down = s > 0 ? (height - (phone ? 84 : pad) - y) / s : (y - pad) / Math.max(1e-6, -s);
    return Math.min(across, down);
  }

  private ray(angle: number, from: number, to: number, phase: number, sway: number) {
    const points: Point[] = [];
    for (let d = from; d < to; d += 12) points.push(this.at(angle + Math.sin(d / 90 + phase) * sway, d));
    return points;
  }

  private tread() {
    const { radius, width, height, foot, centre: [x, y] } = this.shape, random = rng(5), edge = Math.hypot(width, height);
    this.past = this.state.flows.filter((flow) => flow.dir === "out").flatMap((flow) => {
      const angle = this.angle(flow.amount) + (random() - 0.5) * 0.05;
      const path = this.ray(angle, radius + 5, edge, random() * 6, 0.012);
      return walk(path, { size: foot, step: foot * 2.45, seed: 1 + Math.floor(random() * 9999), press: 0.78 + 0.22 * random() })
        .filter((print) => print.x > -20 && print.y > -20 && print.x < width + 20 && print.y < height + 20)
        .map((print) => ({ print, far: Math.hypot(print.x - x, print.y - y) }));
    });
  }

  /** Where each of your payouts ends. Neighbouring amounts stop at different distances, so their labels stay apart. */
  private ends(): End[] {
    const { amounts } = this.state, { phone, short, radius } = this.shape, tight = phone || short;
    const seen = new Map<number, number>(), sizes = [...new Set(amounts)];
    return amounts.slice(0, MAX_ENDS).map((amount) => {
      const nth = seen.get(amount) ?? 0;
      seen.set(amount, nth + 1);
      const angle = this.angle(amount) + (nth % 2 ? 1 : -1) * 0.045 * Math.ceil(nth / 2);
      const near = sizes.filter((other) => other > amount && Math.abs(this.angle(other) - this.angle(amount)) < (tight ? 0.5 : 0.24)).length;
      const full = Math.min(this.room(angle, 46), radius + (phone ? 78 : short ? 74 : 168) + (amounts.length > 1 ? 0 : 14));
      return { amount, nth, angle, reach: full - Math.min(near, 2) * (tight ? 26 : 46) };
    });
  }

  private draw() {
    if (!this.state.flows.length) return;
    const { radius, centre: [x, y], from, foot, phone, width, height } = this.shape, { walked, red, spread } = this.run;
    const size = foot * 1.22, look = { size, step: size * 2.4, red }, ends = this.ends(), edge = spread * Math.hypot(width, height);
    const yours: Print[] = [];
    if (ends.length) {
      const dx = x - from[0], dy = y - from[1], length = Math.hypot(dx, dy) || 1;
      const door: Point = [x - (dx / length) * (radius + 9), y - (dy / length) * (radius + 9)];
      const bend: Point = phone ? [from[0] - 14, (from[1] + door[1]) / 2] : [from[0] + dx * 0.5 - 6, from[1] + dy * 0.3 + 10];
      yours.push(...walk(curve([from, bend, door]), { ...look, to: Math.min(1, walked * 2), seed: 21 }));
      if (walked > 0.5) for (const end of ends) yours.push(...walk(this.ray(end.angle, radius + 6, end.reach - (phone ? 6 : 12), 1, 0.02), { ...look, to: (walked - 0.5) * 2, seed: 33 + end.nth * 7 }));
    }
    this.layer.set([...yours, ...this.past.filter((p) => p.far < edge).map((p) => p.print)]);
    this.mine.you?.classList.toggle("off", walked < 0.04);
    for (const end of this.mine.ends) end.classList.toggle("off", walked < 0.97);
  }

  private label() {
    const { tags, section } = this.parts, { flows, token, amounts, others } = this.state;
    const { width, height, phone, short, radius, centre, from, ticketRight } = this.shape;
    tags.replaceChildren();
    tag(tags, { kind: "logo", logo: HINKAL }, ...centre).style.setProperty("--w", `${radius * 1.18}px`);
    const note: Point = phone ? [width / 2, height - 82] : short ? [width - 128, 68] : width >= 1180 ? [width - 398, 47] : [width - 172, 98];
    const count = flows.filter((flow) => flow.dir === "out").length;
    const legend = tag(tags, { kind: "note", logo: BNB, text: `Each trail is one of ${count} real payouts` }, ...note);
    if (phone) move(legend, boxOf(legend).width / 2 + 20, note[1]);

    const frame = section.getBoundingClientRect(), single = amounts.length === 1;
    this.mine = { ends: [] };
    if (amounts.length) {
      const you = this.mine.you = tag(tags, { kind: "yours", text: others ? "A wallet pays in" : "You pay in" }, from[0] + (phone ? 0 : 14), from[1] + (phone ? -16 : 26));
      const cut = phone ? 0 : ticketRight + 10 - (boxOf(you).left - frame.left);
      if (cut > 0) move(you, from[0] + 14 + cut, from[1] + 26);
    }
    const ends = this.ends();
    for (const { amount, nth, angle, reach } of ends) {
      if (nth) continue;
      const same = ends.filter((end) => end.amount === amount).length, sum = money(amount);
      const alike = lookalikes(flows, token, "out", amount), company = alike ? `like ${alike} other${alike === 1 ? "" : "s"}` : "alone";
      const text = single ? `${others ? "Someone gets" : "They get"} ${sum}` : same > 1 ? `${same} × ${sum}` : sum;
      const node = tag(tags, { kind: "yours", text, ...((!single || alike > 0) && { small: company }) }, ...this.at(angle, reach + (phone ? 10 : 14)));
      if (single) {
        node.classList.add("grab");
        node.addEventListener("pointerdown", this.grab);
      }
      this.mine.ends.push(node);
    }
    const taken = this.settle(frame, legend);
    if (single && amounts[0] !== undefined) this.nearest(amounts[0], taken);
  }

  /** Keeps labels inside the picture and clear of each other. */
  private settle(frame: DOMRect, legend: HTMLElement): DOMRect[] {
    const { section } = this.parts, placed: DOMRect[] = [];
    for (const node of [this.mine.you, ...this.mine.ends.toReversed()]) {
      const body = node?.firstElementChild;
      if (!node || !(body instanceof HTMLElement)) continue;
      const box = boxOf(node), out = Math.max(0, box.right - frame.right + 12) - Math.max(0, frame.left + 12 - box.left);
      if (out) body.style.marginLeft = `${-out * 2}px`;
      for (let down = 6; down < 120 && placed.some((other) => touch(boxOf(node), other)); down += 6) body.style.marginTop = `${down * 2}px`;
      placed.push(boxOf(node));
    }
    const fixed = [...section.querySelectorAll<HTMLElement>("[data-clear]")].map((node) => node.getBoundingClientRect());
    return [...placed, boxOf(legend), ...fixed];
  }

  /** Nobody was paid your amount: names the payout that comes closest, on its own trail. */
  private nearest(amount: number, taken: DOMRect[]) {
    const { phone, radius } = this.shape, { flows, token } = this.state;
    if (lookalikes(flows, token, "out", amount)) return;
    const gap = (other: number) => Math.abs(Math.log(other / amount));
    const closest = flows.filter((flow) => flow.dir === "out").map((flow) => flow.amount).sort((a, b) => gap(a) - gap(b))[0];
    if (closest === undefined) return;
    const node = tag(this.parts.tags, { text: `Closest real payout ${money(Number(closest.toPrecision(5)))}` }, 0, 0), angle = this.angle(closest);
    const frame = this.parts.section.getBoundingClientRect(), inside = ({ left, right }: DOMRect) => left > frame.left + 12 && right < frame.right - 12;
    // Beside its trail, on the side away from yours.
    const aside = (boxOf(node).width / 2 + 12) * (closest < amount ? 1 : -1) * (Math.sin(angle) > 0 ? 1 : -1);
    for (let distance = this.room(angle, phone ? 70 : 90); distance > radius + 26; distance -= 8) {
      const [x, y] = this.at(angle, distance);
      move(node, x + aside, y);
      if (!inside(boxOf(node)) || taken.some((other) => touch(boxOf(node), other))) continue;
      this.mine.ends.push(node);
      return;
    }
    node.remove();
  }

  private readonly grab = (event: PointerEvent) => {
    event.preventDefault();
    this.tweens.get("walked")?.kill();
    this.run.walked = 1;
    this.dragging = true;
    const move = ({ clientX, clientY }: PointerEvent) => {
      const { first, last, centre: [x, y] } = this.shape, frame = this.parts.section.getBoundingClientRect();
      let degrees = Math.atan2(clientY - frame.top - y, clientX - frame.left - x) / RADIANS;
      if (degrees < first - 80) degrees += 360;
      this.parts.onAmount(String(amountAt(Math.max(0, Math.min(1, (degrees - first) / (last - first))))));
    };
    this.stopDrag = () => {
      this.dragging = false;
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", this.stopDrag);
      removeEventListener("pointercancel", this.stopDrag);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", this.stopDrag);
    addEventListener("pointercancel", this.stopDrag);
  };
}
