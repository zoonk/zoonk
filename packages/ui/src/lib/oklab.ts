import { type Channels, toLight } from "./hex-color";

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

function mix({ blue, green, red }: Channels, axis: "a" | "b" | "lightness"): number {
  return CONES.reduce(
    (total, cone) =>
      total + cone[axis] * Math.cbrt(cone.red * red + cone.green * green + cone.blue * blue),
    0,
  );
}

const COLOR = /^#[\da-f]{6}$/iu;

/** A `#rrggbb` in OKLab; null for anything else. */
export function readOklab(color: string): { a: number; b: number; lightness: number } | null {
  if (!COLOR.test(color)) {
    return null;
  }

  const light = toLight(color);
  return { a: mix(light, "a"), b: mix(light, "b"), lightness: mix(light, "lightness") };
}
