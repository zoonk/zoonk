import { ATTACHMENT_LIMITS } from "@zoonk/core/brands/attachments/contract";
import { toPartPixels } from "@zoonk/core/library/steps/contract/picture-part";
import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";
import { clamp } from "@zoonk/utils/clamp";

export type Point = { x: number; y: number };
export type Corner = "bottomEnd" | "bottomStart" | "topEnd" | "topStart";

export const WHOLE: PictureArea = { height: 1, width: 1, x: 0, y: 0 };

/** Finer than any screen draws, and short to store. */
const DIGITS = 10_000;

const round = (share: number) => Math.round(share * DIGITS) / DIGITS;

function toArea({ bottom, left, right, top }: Record<"bottom" | "left" | "right" | "top", number>) {
  return { height: round(bottom - top), width: round(right - left), x: round(left), y: round(top) };
}

const toEdges = ({ height, width, x, y }: PictureArea) => ({
  bottom: y + height,
  left: x,
  right: x + width,
  top: y,
});

/** Where a press on the box that shows `frame` lands on the whole picture. */
export function toPicturePoint({ frame, point }: { frame: PictureArea; point: Point }): Point {
  return { x: frame.x + point.x * frame.width, y: frame.y + point.y * frame.height };
}

/** The area moved, as far as `within` lets it. */
export function moveArea({
  area,
  by,
  within,
}: {
  area: PictureArea;
  by: Point;
  within: PictureArea;
}): PictureArea {
  return {
    ...area,
    x: round(clamp(area.x + by.x, within.x, within.x + within.width - area.width)),
    y: round(clamp(area.y + by.y, within.y, within.y + within.height - area.height)),
  };
}

/** One corner moved while the opposite one stays, never smaller than `least`. */
export function resizeArea({
  area,
  by,
  corner,
  least,
  within,
}: {
  area: PictureArea;
  by: Point;
  corner: Corner;
  least: { height: number; width: number };
  within: PictureArea;
}): PictureArea {
  const [now, most] = [toEdges(area), toEdges(within)];
  const isTop = corner === "topEnd" || corner === "topStart";
  const isStart = corner === "bottomStart" || corner === "topStart";

  return toArea({
    ...now,
    ...(isStart
      ? { left: clamp(now.left + by.x, most.left, now.right - least.width) }
      : { right: clamp(now.right + by.x, now.left + least.width, most.right) }),
    ...(isTop
      ? { top: clamp(now.top + by.y, most.top, now.bottom - least.height) }
      : { bottom: clamp(now.bottom + by.y, now.top + least.height, most.bottom) }),
  });
}

/** A new area with its middle on `point`, moved in from the edges. */
export function areaAround({
  point,
  size,
  within,
}: {
  point: Point;
  size: { height: number; width: number };
  within: PictureArea;
}): PictureArea {
  const area = {
    height: round(Math.min(size.height, within.height)),
    width: round(Math.min(size.width, within.width)),
  };

  return moveArea({
    area: { ...area, x: point.x - area.width / 2, y: point.y - area.height / 2 },
    by: { x: 0, y: 0 },
    within,
  });
}

/** What's left of a ring once only `frame` shows. Null when too little of it does to press. */
export function ringWithin({
  frame,
  ring,
}: {
  frame: PictureArea;
  ring: PictureArea;
}): PictureArea | null {
  const [seen, around] = [toEdges(ring), toEdges(frame)];

  const left = {
    bottom: Math.min(seen.bottom, around.bottom),
    left: Math.max(seen.left, around.left),
    right: Math.min(seen.right, around.right),
    top: Math.max(seen.top, around.top),
  };

  const isSeen =
    left.right - left.left > ring.width / 2 && left.bottom - left.top > ring.height / 2;

  return isSeen ? toArea(left) : null;
}

/** Whether a part would blur on a phone, once the picture is kept at the size lessons draw. */
export function isTooSmall(area: PictureArea, size: { height: number; width: number }): boolean {
  const kept = Math.min(1, ATTACHMENT_LIMITS.edge / Math.max(size.height, size.width));
  const part = toPartPixels(area, size);
  return Math.max(part.height, part.width) * kept < ATTACHMENT_LIMITS.minEdge;
}

/** All of the picture needs no frame. */
export function toFrame(area: PictureArea): PictureArea | null {
  const edge = 0.005;
  const isWhole = area.width > 1 - edge && area.height > 1 - edge;
  return isWhole ? null : area;
}
