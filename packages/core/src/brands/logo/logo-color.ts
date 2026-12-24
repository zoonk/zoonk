import sharp from "sharp";

const SAMPLE_EDGE = 32;
const CHANNELS = 4;
const OPAQUE = 128;
/** A gray, black or white has no hue worth carrying; the page keeps its own ink instead. */
const MIN_SATURATION = 0.25;
const MIN_LIGHTNESS = 0.12;
const MAX_LIGHTNESS = 0.9;
const HUE_BUCKET = 30;
/** An icon that is mostly gray with a speck of color isn't that color. */
const MIN_SHARE = 0.04;

const MAX_CHANNEL = 255;
const HEX = 16;
const ALPHA = 3;
/** An icon never needs more, and a huge picture would cost memory. */
const MAX_PIXELS = 16_777_216;
const FULL_TURN = 360;
const SEXTANT = 60;

type Channel = "blue" | "green" | "red";
type Pixel = Record<Channel, number> & { hue: number };

/** Where each channel sits on the color wheel, in sextants. */
const SECTORS = { blue: 4, green: 2, red: 0 } as const;

function findStrongest({ blue, green, red }: Record<Channel, number>): Channel {
  if (red >= green && red >= blue) {
    return "red";
  }

  return green >= blue ? "green" : "blue";
}

function toPixel([red = 0, green = 0, blue = 0]: readonly number[]): Pixel | null {
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2 / MAX_CHANNEL;
  const spread = max - min;

  if (lightness < MIN_LIGHTNESS || lightness > MAX_LIGHTNESS) {
    return null;
  }

  if (spread / MAX_CHANNEL / (1 - Math.abs(2 * lightness - 1)) < MIN_SATURATION) {
    return null;
  }

  const lean = { blue: red - green, green: blue - red, red: green - blue };
  const strongest = findStrongest({ blue, green, red });
  const turn = lean[strongest] / spread + SECTORS[strongest];

  return { blue, green, hue: (turn * SEXTANT + FULL_TURN) % FULL_TURN, red };
}

function average(pixels: readonly Pixel[], channel: Channel): string {
  const mean = pixels.reduce((total, pixel) => total + pixel[channel], 0) / pixels.length;
  return Math.round(mean).toString(HEX).padStart(2, "0");
}

/** The hue an icon mostly shows, as `#rrggbb`; null for a black, white or gray one. */
export async function readIconColor(icon: Uint8Array): Promise<string | null> {
  const { data } = await sharp(icon, { limitInputPixels: MAX_PIXELS })
    .resize(SAMPLE_EDGE, SAMPLE_EDGE, { fit: "inside", kernel: "nearest" })
    .ensureAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const visible = Array.from({ length: data.length / CHANNELS }, (_, index) => [
    ...data.subarray(index * CHANNELS, (index + 1) * CHANNELS),
  ]).filter((pixel) => (pixel[ALPHA] ?? 0) >= OPAQUE);

  const colored = visible.map((pixel) => toPixel(pixel)).filter((pixel) => pixel !== null);
  const byHue = Map.groupBy(colored, (pixel) => Math.floor(pixel.hue / HUE_BUCKET));
  const [largest = []] = [...byHue.values()].toSorted((a, b) => b.length - a.length);

  return largest.length > visible.length * MIN_SHARE
    ? `#${average(largest, "red")}${average(largest, "green")}${average(largest, "blue")}`
    : null;
}

const THEME_COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;

/** The color a site declares for a browser's bar, unless it's a black, white or gray. */
export function readThemeColor(value: string | null): string | null {
  const { blue = "", green = "", red = "" } = THEME_COLOR.exec(value ?? "")?.groups ?? {};
  const channels = [red, green, blue].map((channel) => Number.parseInt(channel, HEX));
  return red && toPixel(channels) ? value : null;
}
