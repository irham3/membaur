import { STEEL, type Painter } from "./painter.ts";
import type { Print } from "./paths.ts";

/** The same trails on a plain 2D canvas over a still of the snow: shown first, and kept where WebGL is missing. */
export class Flat implements Painter {
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly canvas: HTMLCanvasElement;
  private box = { width: 1, height: 1 };
  private disc = { x: 0, y: 0, radius: 0 };
  private prints: Print[] = [];
  private readonly steel = new Image();

  constructor(canvas: HTMLCanvasElement, onReady: () => void) {
    this.canvas = canvas;
    this.pen = canvas.getContext("2d");
    this.steel.onload = onReady;
    this.steel.src = STEEL;
  }

  resize(width: number, height: number) {
    const ratio = Math.min(2, devicePixelRatio);
    this.box = { width, height };
    this.canvas.width = width * ratio;
    this.canvas.height = height * ratio;
    this.pen?.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  plate(x: number, y: number, radius: number) { this.disc = { x, y, radius }; }
  calm() { /* The still has no drifts to smooth. */ }
  set(prints: Print[]) { this.prints = prints; }

  draw() {
    const { pen, disc: { x, y, radius } } = this;
    if (!pen) return;
    pen.clearRect(0, 0, this.box.width, this.box.height);
    // The far wall catches the sun, the near one keeps it out, and the floor lies between them.
    for (const p of this.prints) this.boot(p, 1.1, "rgb(255 255 255 / 75%)", 1);
    for (const p of this.prints) this.boot(p, 0, p.red > 0.5 ? "#8f1408" : "#8f98a3", 1);
    for (const p of this.prints) this.boot(p, 0.9, p.red > 0.5 ? "#c9200f" : "#b9c0c8", 0.72);
    if (radius <= 0) return;
    pen.save();
    pen.shadowColor = "rgb(40 48 64 / 60%)";
    pen.shadowBlur = 18;
    pen.shadowOffsetX = 11;
    pen.shadowOffsetY = 7;
    pen.fillStyle = "#2a2c2f";
    pen.beginPath();
    pen.arc(x, y, radius - 1, 0, 7);
    pen.fill();
    pen.restore();
    const side = radius * 2.08;
    if (this.steel.naturalWidth) pen.drawImage(this.steel, x - side / 2, y - side / 2, side, side);
  }

  dispose() { this.prints = []; }

  private boot({ x, y, angle, size }: Print, shift: number, colour: string, scale: number) {
    const { pen } = this;
    if (!pen) return;
    const c = Math.cos(angle), s = Math.sin(angle), at = (d: number) => [x - s * d * size + shift, y + c * d * size + shift] as const;
    pen.fillStyle = colour;
    pen.beginPath();
    pen.ellipse(...at(0.34), size * 0.36 * scale, size * 0.6 * scale, angle, 0, 7);
    pen.ellipse(...at(-0.56), size * 0.28 * scale, size * 0.38 * scale, angle, 0, 7);
    pen.fill();
  }
}
