type Channels = Record<"blue" | "green" | "red", number>;

const HEX = 16;
const MAX_CHANNEL = 255;
const COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;
const SRGB = { gamma: 2.4, knee: 0.04045, offset: 0.055, slope: 12.92 };

/** OKLab's lightness: how much of each channel the eye's three cones take in, and what each adds. */
const LONG = { blue: 0.0514459929, green: 0.5363325363, red: 0.4122214708, weight: 0.2104542553 };
const MEDIUM = { blue: 0.1073969566, green: 0.6806995451, red: 0.2119034982, weight: 0.793617785 };
const SHORT = { blue: 0.6299787005, green: 0.2817188376, red: 0.0883024619, weight: -0.0040720468 };

const LIGHT = 0.71;

function toLinear(channel: string): number {
  const value = Number.parseInt(channel, HEX) / MAX_CHANNEL;

  return value <= SRGB.knee
    ? value / SRGB.slope
    : ((value + SRGB.offset) / (1 + SRGB.offset)) ** SRGB.gamma;
}

function getLightness({ blue, green, red }: Channels): number {
  return [LONG, MEDIUM, SHORT].reduce(
    (total, cone) =>
      total + cone.weight * Math.cbrt(cone.red * red + cone.green * green + cone.blue * blue),
    0,
  );
}

/** Black or white letters, whichever reads on a company's own `#rrggbb`. CSS can't decide it for `next/og`. */
export function getCompanyInk(color: string): "#000000" | "#ffffff" {
  const { blue = "", green = "", red = "" } = COLOR.exec(color)?.groups ?? {};

  const lightness = getLightness({
    blue: toLinear(blue),
    green: toLinear(green),
    red: toLinear(red),
  });

  return lightness > LIGHT ? "#000000" : "#ffffff";
}
