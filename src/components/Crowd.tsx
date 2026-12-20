import gsap from "gsap";
import { useEffect, useRef } from "react";
import type { Flow } from "../lib/sqd.ts";

const PAPER = "237, 239, 233";
const YOU = "255, 138, 102";
const CYCLE = 16;
const ENTER = 0.3;
const LEAVE = 0.72;
const MAX_DOTS = 80;

type Dot = { radius: number; offset: number; lane: number; exit: number; orbit: number; angle: number; you: boolean };
type Point = { x: number; y: number };

/** A stable pseudo-random number in [0, 1), so every visit draws the same crowd. */
const noise = (n: number) => Math.abs(Math.sin(n * 91.7) * 43758.5453) % 1;

function dotsFrom(flows: Flow[]): Dot[] {
  return flows.slice(-MAX_DOTS).map((flow, i, all) => ({
    radius: 2 + Math.log10(1 + flow.amount) * 1.5,
    // Yours starts its journey first, so the marked ring is on screen when the page opens.
    offset: (i - (all.length >> 1) + all.length) % all.length / all.length,
    lane: noise(i + 1),
    exit: noise(i + 101),
    orbit: Math.sqrt(noise(i + 201)),
    angle: noise(i + 301) * Math.PI * 2,
    you: i === all.length >> 1,
  }));
}

const curve = (from: Point, to: Point, t: number): Point => {
  const s = t * t * (3 - 2 * t);
  return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * s };
};

function draw(ctx: CanvasRenderingContext2D, width: number, height: number, dots: Dot[], seconds: number) {
  const centre = { x: width / 2, y: height / 2 };
  const pool = Math.min(width, height) * 0.34;
  ctx.clearRect(0, 0, width, height);

  // Contour lines of the pool.
  ctx.lineWidth = 1;
  for (let ring = 1; ring <= 7; ring++) {
    ctx.strokeStyle = `rgba(${PAPER}, ${0.22 - ring * 0.025})`;
    ctx.beginPath();
    for (let i = 0; i <= 90; i++) {
      const a = (i / 90) * Math.PI * 2;
      const r = pool * (0.55 + ring * 0.17) * (1 + 0.04 * Math.sin(a * 3 + ring + seconds * 0.15));
      ctx.lineTo(centre.x + Math.cos(a) * r, centre.y + Math.sin(a) * r);
    }
    ctx.stroke();
  }

  const inside = (dot: Dot, u: number): Point => {
    const a = dot.angle + (u - ENTER) * 9;
    return { x: centre.x + Math.cos(a) * dot.orbit * pool * 0.85, y: centre.y + Math.sin(a) * dot.orbit * pool * 0.85 };
  };

  for (const dot of dots) {
    const u = (seconds / CYCLE + dot.offset) % 1;
    const arriving = u < ENTER;
    const leaving = u >= LEAVE;
    const at = arriving
      ? curve({ x: -10, y: dot.lane * height }, inside(dot, ENTER), u / ENTER)
      : leaving
        ? curve(inside(dot, LEAVE), { x: width + 10, y: dot.exit * height }, (u - LEAVE) / (1 - LEAVE))
        : inside(dot, u);
    // Yours is marked on the way in only: inside the pool nothing sets it apart.
    const colour = dot.you && arriving ? YOU : PAPER;
    ctx.beginPath();
    ctx.arc(at.x, at.y, dot.radius, 0, Math.PI * 2);
    if (arriving) {
      ctx.strokeStyle = `rgba(${colour}, 0.9)`;
      ctx.lineWidth = dot.you ? 3 : 1.25;
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(${colour}, ${leaving ? 0.55 : 0.85})`;
      ctx.fill();
    }
  }
}

/** The pool replayed: each dot is one real transfer, entering, mixing and leaving. */
export function Crowd({ flows }: { flows: Flow[] }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dots = dotsFrom(flows);
    const start = gsap.ticker.time;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let visible = true;
    const paint = (seconds: number) => draw(ctx, canvas.clientWidth, canvas.clientHeight, dots, still ? 3 : seconds);
    const tick = (seconds: number) => {
      if (visible) paint(seconds - start);
    };
    const resize = new ResizeObserver(() => {
      const ratio = Math.min(2, window.devicePixelRatio);
      canvas.width = canvas.clientWidth * ratio;
      canvas.height = canvas.clientHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      paint(gsap.ticker.time - start);
    });
    resize.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => (visible = entry?.isIntersecting ?? true));
    seen.observe(canvas);
    if (!still) gsap.ticker.add(tick);
    return () => {
      gsap.ticker.remove(tick);
      resize.disconnect();
      seen.disconnect();
    };
  }, [flows]);

  return <canvas ref={ref} className="crowd" role="img" aria-label="Pool transfers drifting into a pool, mixing, and leaving. One marked dot looks like the others once inside." />;
}
