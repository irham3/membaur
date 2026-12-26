import { Layer } from "./layer.ts";
import { curve, rng, walk, type Point } from "./paths.ts";

const TRAILS = 34;

/** The closing picture: your trail among many, all going the same way. */
export class EndField {
  private readonly layer: Layer;
  private readonly watcher: ResizeObserver;

  constructor(section: HTMLElement, snow: HTMLElement) {
    this.layer = new Layer(snow, 400);
    this.watcher = new ResizeObserver(() => this.layout(section.clientWidth, section.clientHeight));
    this.watcher.observe(section);
  }

  dispose() {
    this.watcher.disconnect();
    this.layer.dispose();
  }

  private layout(width: number, height: number) {
    const phone = width < 700, random = rng(9);
    this.layer.resize(width, height);
    this.layer.calm(width * 0.2, height * 0.35, width * 0.4, height * 0.5);
    const crowd = Array.from({ length: TRAILS }, (_, i) => {
      const y = height * (phone ? 0.52 + random() * 0.3 : 0.12 + random() * 0.66), lean = (random() - 0.5) * 90;
      const path: Point[] = [[width * (phone ? 0.1 : 0.42) + random() * 200, height + 40], [width * (0.6 + random() * 0.16), y + 60 + lean], [width + 30, y]];
      return walk(curve(path, 80), { size: 8.4, step: 20.5, seed: 50 + i });
    });
    const yours = walk(curve([[width * (phone ? 0.3 : 0.5), height + 40], [width * 0.68, height * (phone ? 0.72 : 0.56)], [width + 30, height * (phone ? 0.6 : 0.36)]], 80), { size: 10, step: 24, red: 1, seed: 8 });
    this.layer.set([...yours, ...crowd.flat()]);
  }
}
