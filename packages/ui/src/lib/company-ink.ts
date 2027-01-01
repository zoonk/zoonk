import { type Channels, toLight } from "./hex-color";

/** OKLab's lightness: how much of each channel the eye's three cones take in, and what each adds. */
const LONG = { blue: 0.0514459929, green: 0.5363325363, red: 0.4122214708, weight: 0.2104542553 };
const MEDIUM = { blue: 0.1073969566, green: 0.6806995451, red: 0.2119034982, weight: 0.793617785 };
const SHORT = { blue: 0.6299787005, green: 0.2817188376, red: 0.0883024619, weight: -0.0040720468 };

const LIGHT = 0.71;

function getLightness({ blue, green, red }: Channels): number {
  return [LONG, MEDIUM, SHORT].reduce(
    (total, cone) =>
      total + cone.weight * Math.cbrt(cone.red * red + cone.green * green + cone.blue * blue),
    0,
  );
}

/** Black or white letters, whichever reads on a company's own `#rrggbb`. CSS can't decide it for `next/og`. */
export function getCompanyInk(color: string): "#000000" | "#ffffff" {
  return getLightness(toLight(color)) > LIGHT ? "#000000" : "#ffffff";
}
