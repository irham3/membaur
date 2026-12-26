export const HINKAL = "brand/partners/hinkal-logo.svg";
export const BNB = "brand/partners/bnb-chain-symbol.svg";

type Tag = { kind?: "scale" | "note" | "yours" | "logo"; text?: string; small?: string; logo?: string };

/** A label standing on the snow, centred on a point. The words also exist in the page, so these are decoration. */
export function tag(layer: HTMLElement, { kind = "scale", text, small, logo }: Tag, x: number, y: number): HTMLElement {
  const node = document.createElement("div"), body = document.createElement("span");
  node.className = `tag ${kind}`;
  if (logo) {
    const image = document.createElement("img");
    image.src = logo;
    image.alt = "";
    image.draggable = false;
    body.append(image);
  }
  if (text) body.append(text);
  if (small) {
    const extra = document.createElement("small");
    extra.textContent = small;
    body.append(extra);
  }
  node.append(body);
  move(node, x, y);
  layer.append(node);
  return node;
}

export const move = (node: HTMLElement, x: number, y: number) => { node.style.transform = `translate(${x}px, ${y}px)`; };
export const boxOf = (node: HTMLElement) => (node.firstElementChild ?? node).getBoundingClientRect();

const AIR = 5;
export const touch = (a: DOMRect, b: DOMRect) =>
  a.left < b.right + AIR && a.right > b.left - AIR && a.top < b.bottom + AIR && a.bottom > b.top - AIR;
