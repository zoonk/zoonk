import { type PictureArea } from "./product-screen-schemas";

/** An area of a picture, counted from the part that's left once the rest is cut off. */
export function toPartArea(area: PictureArea, part: PictureArea): PictureArea {
  const x = Math.max(0, (area.x - part.x) / part.width);
  const y = Math.max(0, (area.y - part.y) / part.height);

  return {
    height: Math.min(1 - y, area.height / part.height),
    width: Math.min(1 - x, area.width / part.width),
    x,
    y,
  };
}

/** The part of a picture in its own pixels, for whoever cuts it out. */
export function toPartPixels(
  part: PictureArea,
  { height, width }: { height: number; width: number },
): { height: number; left: number; top: number; width: number } {
  const left = Math.round(part.x * width);
  const top = Math.round(part.y * height);

  return {
    height: Math.min(height - top, Math.max(1, Math.round(part.height * height))),
    left,
    top,
    width: Math.min(width - left, Math.max(1, Math.round(part.width * width))),
  };
}
