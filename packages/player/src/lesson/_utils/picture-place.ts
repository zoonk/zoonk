import { type PictureArea } from "@zoonk/core/library/steps/contract/product-screen-schemas";

type Place = { height: string; left: string; top: string; width: string };

/** How much of a picture on a phone its play button takes at a corner, with the ring around what's under it. */
const CORNER = { height: 0.34, width: 0.24 };

export type PictureCorner = "bottom-left" | "bottom-right";

/** Where a button on a picture covers nothing someone has to press. */
export function pickCorner({
  frame,
  ring,
}: {
  frame: PictureArea;
  ring: PictureArea | undefined;
}): PictureCorner {
  const isUnder =
    ring !== undefined &&
    ring.x + ring.width > frame.x + frame.width * (1 - CORNER.width) &&
    ring.y + ring.height > frame.y + frame.height * (1 - CORNER.height);

  return isUnder ? "bottom-left" : "bottom-right";
}

export const WHOLE_PICTURE: PictureArea = { height: 1, width: 1, x: 0, y: 0 };

/** To a hundredth of a percent, finer than any screen draws. */
const PRECISION = 10_000;

function percent(share: number): string {
  return `${String(Math.round(share * PRECISION) / (PRECISION / 100))}%`;
}

/** Where the whole picture goes so that `frame` fills the box it's cut to. */
export function placePicture(frame: PictureArea): Place {
  return {
    height: percent(1 / frame.height),
    left: percent(-frame.x / frame.width),
    top: percent(-frame.y / frame.height),
    width: percent(1 / frame.width),
  };
}

export function placeInFrame({ area, frame }: { area: PictureArea; frame: PictureArea }): Place {
  return {
    height: percent(area.height / frame.height),
    left: percent((area.x - frame.x) / frame.width),
    top: percent((area.y - frame.y) / frame.height),
    width: percent(area.width / frame.width),
  };
}

/** Large enough that a ring goes around the smallest icon instead of over it. */
const SMALLEST_RING = "2.25rem";

export function placeRing({
  area,
  frame,
}: {
  area: PictureArea;
  frame: PictureArea;
}): Place & { translate: string } {
  const { height, width } = placeInFrame({ area, frame });
  const middle = { ...area, x: area.x + area.width / 2, y: area.y + area.height / 2 };
  const { left, top } = placeInFrame({ area: middle, frame });

  return {
    height: `max(${height}, ${SMALLEST_RING})`,
    left,
    top,
    translate: "-50% -50%",
    width: `max(${width}, ${SMALLEST_RING})`,
  };
}

/**
 * The most of `frame` that fills a box of another shape: its middle when it's too wide, and its top
 * when it's too tall, since a screen says what it is at its top.
 */
export function cropToRatio({
  frame,
  ratio,
  size: { height, width },
}: {
  frame: PictureArea;
  /** The box's width over its height. */
  ratio: number;
  /** The whole picture's, in pixels. */
  size: { height: number; width: number };
}): PictureArea {
  const wider = (frame.width * width) / (frame.height * height) / ratio;

  if (wider <= 1) {
    return { ...frame, height: frame.height * wider };
  }

  const shown = frame.width / wider;
  return { ...frame, width: shown, x: frame.x + (frame.width - shown) / 2 };
}
