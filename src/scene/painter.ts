import type { Print } from "./paths.ts";

/** The plate, rendered from above. */
export const STEEL = "plate.webp";

/** Draws one patch of snow. Coordinates are CSS pixels from the top left of the patch. */
export type Painter = {
  resize(width: number, height: number): void;
  plate(x: number, y: number, radius: number): void;
  /** An area kept smooth, for words to stand on. */
  calm(x: number, y: number, radiusX: number, radiusY: number): void;
  set(prints: Print[]): void;
  draw(): void;
  dispose(): void;
};
