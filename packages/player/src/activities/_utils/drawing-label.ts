export type LabelAnchor = "end" | "middle" | "start";
export type LabelBox = { bottom: number; left: number; right: number; top: number };
type LabelPoint = { x: number; y: number };
export type LabelSegment = { from: LabelPoint; to: LabelPoint };

/** The room a label's halo needs between it and a line, so the line never shows through it. */
export const LABEL_CLEARANCE = 3;

const LABEL_CHARACTER_WIDTH = 7;

/** A 12px label's width before it's drawn, generous so a guess never lets it pass an edge. */
export function estimatedLabelWidth(text: string): number {
  return text.length * LABEL_CHARACTER_WIDTH;
}

/** An axis label is centered on its tick, unless that would take it past an end of its axis: then it starts or ends at its tick. */
export function edgeAnchor({
  at,
  range,
  width,
}: {
  at: number;
  range: readonly [number, number];
  width: number;
}): LabelAnchor {
  if (at - width / 2 < range[0]) {
    return "start";
  }

  return at + width / 2 > range[1] ? "end" : "middle";
}

export function touchesSegment(
  box: LabelBox,
  { from, to }: LabelSegment,
  clearance = LABEL_CLEARANCE,
): boolean {
  const top = box.top - clearance;
  const bottom = box.bottom + clearance;
  const low = Math.max(top, Math.min(from.y, to.y));
  const high = Math.min(bottom, Math.max(from.y, to.y));

  if (low > high) {
    return false;
  }

  const xAt = (y: number) => from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x);
  const xs = from.y === to.y ? [from.x, to.x] : [xAt(low), xAt(high)];

  return Math.max(...xs) >= box.left - clearance && Math.min(...xs) <= box.right + clearance;
}

export function measureDrawingLabel({
  element,
  pixelSize = 1,
}: {
  element: SVGTextElement;
  pixelSize?: number;
}): { height: number; width: number; offsetX: number; offsetY: number } {
  const box = element.getBBox();
  const inPixels = (value: number) => Number((value / pixelSize).toFixed(3));

  return {
    height: inPixels(box.height),
    offsetX: inPixels(box.x + box.width / 2 - Number(element.getAttribute("x"))),
    offsetY: inPixels(box.y + box.height / 2 - Number(element.getAttribute("y"))),
    width: inPixels(box.width),
  };
}

export function touchesBox(box: LabelBox, other: LabelBox, clearance = LABEL_CLEARANCE): boolean {
  return (
    box.left < other.right + clearance &&
    box.right > other.left - clearance &&
    box.top < other.bottom + clearance &&
    box.bottom > other.top - clearance
  );
}
