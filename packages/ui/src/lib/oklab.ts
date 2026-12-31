type Channels = Record<"blue" | "green" | "red", number>;

/** OKLab: how much of each channel the eye's three cones take in, and what each adds. */
const CONES = [
  {
    a: 1.9779984951,
    b: 0.0259040371,
    blue: 0.0514459929,
    green: 0.5363325363,
    lightness: 0.2104542553,
    red: 0.4122214708,
  },
  {
    a: -2.428592205,
    b: 0.7827717662,
    blue: 0.1073969566,
    green: 0.6806995451,
    lightness: 0.793617785,
    red: 0.2119034982,
  },
  {
    a: 0.4505937099,
    b: -0.808675766,
    blue: 0.6299787005,
    green: 0.2817188376,
    lightness: -0.0040720468,
    red: 0.0883024619,
  },
] as const;

const HEX = 16;
const MAX_CHANNEL = 255;
const COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;
const SRGB = { gamma: 2.4, knee: 0.04045, offset: 0.055, slope: 12.92 };

function toLinear(channel: string): number {
  const value = Number.parseInt(channel, HEX) / MAX_CHANNEL;

  return value <= SRGB.knee
    ? value / SRGB.slope
    : ((value + SRGB.offset) / (1 + SRGB.offset)) ** SRGB.gamma;
}

function mix({ blue, green, red }: Channels, axis: "a" | "b" | "lightness"): number {
  return CONES.reduce(
    (total, cone) =>
      total + cone[axis] * Math.cbrt(cone.red * red + cone.green * green + cone.blue * blue),
    0,
  );
}

/** A `#rrggbb` in OKLab; null for anything else. */
export function readOklab(color: string): { a: number; b: number; lightness: number } | null {
  const { blue, green, red } = COLOR.exec(color)?.groups ?? {};

  if (!blue || !green || !red) {
    return null;
  }

  const channels = { blue: toLinear(blue), green: toLinear(green), red: toLinear(red) };
  return { a: mix(channels, "a"), b: mix(channels, "b"), lightness: mix(channels, "lightness") };
}
