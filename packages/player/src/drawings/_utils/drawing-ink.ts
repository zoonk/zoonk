import { type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";

type Rgba = readonly [red: number, green: number, blue: number, opacity: number];

/** A color by day and by night: both travel together, so no picture depends on knowing the theme. */
export type Ink = { day: Rgba; night: Rgba };

const CLEAR: Rgba = [0, 0, 0, 0];
const CHANNEL_MAX = 255;

function readHex(hex: string | null): Rgba {
  if (!hex) {
    return CLEAR;
  }

  const [red = 0, green = 0, blue = 0, opacity = 0] = (hex.match(/[\da-f]{2}/gu) ?? []).map(
    (channel) => Number.parseInt(channel, 16),
  );

  return [red, green, blue, opacity / CHANNEL_MAX];
}

export function readInk({ day, night }: DrawingBook["colors"][number]): Ink {
  return { day: readHex(day), night: readHex(night) };
}

export function mixNumbers(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

/** What comes from nothing, or goes to it, fades as its own color. */
function mixRgba(from: Rgba, to: Rgba, progress: number): Rgba {
  const [red, green, blue] = from[3] === 0 ? to : from;
  const target = to[3] === 0 ? from : to;

  return [
    mixNumbers(red, target[0], progress),
    mixNumbers(green, target[1], progress),
    mixNumbers(blue, target[2], progress),
    mixNumbers(from[3], to[3], progress),
  ];
}

export const NO_INK: Ink = { day: CLEAR, night: CLEAR };

export function mixInks(
  from: Ink | undefined,
  to: Ink | undefined,
  progress: number,
): Ink | undefined {
  if (!from && !to) {
    return undefined;
  }

  const [start, end] = [from ?? NO_INK, to ?? NO_INK];

  return {
    day: mixRgba(start.day, end.day, progress),
    night: mixRgba(start.night, end.night, progress),
  };
}

function rgbaCss([red, green, blue, opacity]: Rgba): string {
  const channels = [red, green, blue].map((channel) => Math.round(channel));
  return `rgb(${channels.join(" ")} / ${opacity.toFixed(3)})`;
}

export function inkCss(ink: Ink | undefined): string {
  return ink ? `light-dark(${rgbaCss(ink.day)}, ${rgbaCss(ink.night)})` : "none";
}

const COLORFUL_SPREAD = 60;
const COLORFUL_OPACITY = 0.5;

export function isColorful({ day }: Ink): boolean {
  const channels = day.slice(0, 3);

  return (
    day[3] > COLORFUL_OPACITY && Math.max(...channels) - Math.min(...channels) > COLORFUL_SPREAD
  );
}
