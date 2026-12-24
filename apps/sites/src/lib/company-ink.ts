type Channels = Record<"blue" | "green" | "red", number>;

const HEX = 16;
const MAX_CHANNEL = 255;
const COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;
const SRGB = { gamma: 2.4, knee: 0.0405, offset: 0.055, slope: 12.92 };

/** OKLab's lightness: how much of each channel an eye's three cones take in, and what each adds. */
const LONG = { blue: 0.0514, green: 0.5363, red: 0.4122, weight: 0.2105 };
const MEDIUM = { blue: 0.1074, green: 0.6807, red: 0.2119, weight: 0.7936 };
const SHORT = { blue: 0.63, green: 0.2817, red: 0.0883, weight: -0.0041 };

/** `CompanyMark`'s cut. */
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

/** What `CompanyMark` writes on a company's `#rrggbb`, for `next/og`, which can't read its `oklch()`. */
export function getCompanyInk(color: string): "#000000" | "#ffffff" {
  const { blue = "", green = "", red = "" } = COLOR.exec(color)?.groups ?? {};

  const lightness = getLightness({
    blue: toLinear(blue),
    green: toLinear(green),
    red: toLinear(red),
  });

  return lightness > LIGHT ? "#000000" : "#ffffff";
}
