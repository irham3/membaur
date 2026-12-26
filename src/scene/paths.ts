// Boot prints along a path. No drawing here, so the page can place trails before the renderer has loaded.
export type Point = readonly [x: number, y: number];
export type Print = { x: number; y: number; angle: number; size: number; foot: number; red: number; press: number; mark: number };

/** A small seeded generator, so a trail looks the same on every visit. */
export function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

type Walk = { step: number; size: number; red?: number; to?: number; seed?: number; press?: number };

/** Prints along a path, alternate feet, slightly uneven. `to` stops the walk part way. */
export function walk(points: Point[], { step, size, red = 0, to = 1, seed = 7, press = 1 }: Walk): Print[] {
  const random = rng(seed + 11);
  const marks: number[] = [];
  let total = 0;
  points.forEach(([x, y], i) => {
    const before = points[i - 1];
    if (before) total += Math.hypot(x - before[0], y - before[1]);
    marks.push(total);
  });
  const prints: Print[] = [];
  let foot = random() > 0.5 ? 1 : -1;
  let k = 1;
  for (let d = step * (0.3 + random() * 0.7); d < total; d += step * (0.9 + random() * 0.2)) {
    foot = -foot;
    const turn = (random() - 0.5) * 0.22, aside = foot * size * 0.52 + (random() - 0.5) * size * 0.22;
    if (d / total > to) break;
    while (k < marks.length - 1 && (marks[k] ?? 0) < d) k++;
    const a = points[k - 1], b = points[k];
    if (!a || !b) break;
    const start = marks[k - 1] ?? 0, dx = b[0] - a[0], dy = b[1] - a[1], length = Math.hypot(dx, dy) || 1, f = (d - start) / length;
    prints.push({
      x: a[0] + dx * f - (dy / length) * aside,
      y: a[1] + dy * f + (dx / length) * aside,
      angle: Math.atan2(dy, dx) - Math.PI / 2 + foot * 0.13 + turn,
      size, foot, red, press, mark: random() * 90,
    });
  }
  return prints;
}

const mirror = (a: Point, b: Point): Point => [2 * a[0] - b[0], 2 * a[1] - b[1]];

/** A smooth curve through the given points (centripetal Catmull-Rom, so it never loops back on itself). */
export function curve(points: Point[], steps = 60): Point[] {
  const first = points[0], second = points[1], last = points.at(-1), beforeLast = points.at(-2);
  if (!first || !second || !last || !beforeLast) return points;
  const all = [mirror(first, second), ...points, mirror(last, beforeLast)];
  return Array.from({ length: steps + 1 }, (_, i) => {
    const at = (i / steps) * (points.length - 1), low = Math.min(points.length - 2, Math.floor(at)), t = at - low;
    const [p0 = first, p1 = first, p2 = last, p3 = last] = all.slice(low, low + 4);
    const gap = (a: Point, b: Point) => Math.max(1e-4, Math.hypot(b[0] - a[0], b[1] - a[1])) ** 0.5;
    const d0 = gap(p0, p1), d1 = gap(p1, p2), d2 = gap(p2, p3);
    const along = (axis: 0 | 1) => {
      const a = p0[axis], b = p1[axis], c = p2[axis], d = p3[axis];
      const out = ((b - a) / d0 - (c - a) / (d0 + d1) + (c - b) / d1) * d1;
      const into = ((c - b) / d1 - (d - b) / (d1 + d2) + (d - c) / d2) * d1;
      return b + out * t + (3 * (c - b) - 2 * out - into) * t * t + (2 * (b - c) + out + into) * t * t * t;
    };
    return [along(0), along(1)] as const;
  });
}
