import type { Painter } from "./painter.ts";
import type { Print } from "./paths.ts";

/** The same trails on a plain 2D canvas over a still of the snow: shown first, and kept where WebGL is missing. */
export class Flat implements Painter {
  private readonly pen: CanvasRenderingContext2D | null;
  private readonly canvas: HTMLCanvasElement;
  private box = { width: 1, height: 1 };
  private disc = { x: 0, y: 0, radius: 0 };
  private prints: Print[] = [];

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.pen = canvas.getContext("2d");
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
    // A lit far edge first, then the hollow, so each print reads as pressed in.
    for (const p of this.prints) this.boot(p, 0.9, "rgb(255 255 255 / 80%)");
    for (const p of this.prints) this.boot(p, 0, p.red > 0.5 ? "#c9200f" : "#969da5");
    if (radius <= 0) return;
    pen.save();
    pen.shadowColor = "rgb(26 32 48 / 45%)";
    pen.shadowBlur = 16;
    pen.shadowOffsetX = 6;
    pen.shadowOffsetY = 5;
    const steel = pen.createConicGradient(0.6, x, y);
    ["#1a1c1f", "#34373b", "#1a1c1f", "#2a2d31", "#1a1c1f", "#34373b", "#1a1c1f"].forEach((shade, i) => steel.addColorStop(i / 6, shade));
    pen.fillStyle = steel;
    pen.beginPath();
    pen.arc(x, y, radius, 0, 7);
    pen.fill();
    pen.restore();
    pen.strokeStyle = "#a9afb6";
    pen.lineWidth = 2;
    pen.stroke();
  }

  dispose() { this.prints = []; }

  private boot({ x, y, angle, size }: Print, shift: number, colour: string) {
    const { pen } = this;
    if (!pen) return;
    const c = Math.cos(angle), s = Math.sin(angle), at = (d: number) => [x - s * d * size + shift, y + c * d * size + shift] as const;
    pen.fillStyle = colour;
    pen.beginPath();
    pen.ellipse(...at(0.34), size * 0.36, size * 0.6, angle, 0, 7);
    pen.ellipse(...at(-0.56), size * 0.28, size * 0.38, angle, 0, 7);
    pen.fill();
  }
}
