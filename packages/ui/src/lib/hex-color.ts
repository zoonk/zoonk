export type Channels = Record<"blue" | "green" | "red", number>;

const HEX = 16;
const MAX_CHANNEL = 255;
const COLOR = /^#(?<red>[\da-f]{2})(?<green>[\da-f]{2})(?<blue>[\da-f]{2})$/iu;
const SRGB = { gamma: 2.4, knee: 0.04045, offset: 0.055, slope: 12.92 };

/** How much of a color's light each channel carries, as WCAG counts it. */
const LUMINANCE = { blue: 0.0722, green: 0.7152, red: 0.2126 };
/** What WCAG adds for the light a screen reflects. */
const GLARE = 0.05;

const toShare = (channel: string) => Number.parseInt(channel, HEX) / MAX_CHANNEL;

function toChannels(color: string): Channels {
  const { blue = "", green = "", red = "" } = COLOR.exec(color)?.groups ?? {};
  return { blue: toShare(blue), green: toShare(green), red: toShare(red) };
}

function toLinear(channel: number): number {
  return channel <= SRGB.knee
    ? channel / SRGB.slope
    : ((channel + SRGB.offset) / (1 + SRGB.offset)) ** SRGB.gamma;
}

/** A `#rrggbb` as amounts of light. */
export function toLight(color: string): Channels {
  const { blue, green, red } = toChannels(color);
  return { blue: toLinear(blue), green: toLinear(green), red: toLinear(red) };
}

function getLuminance(color: string): number {
  const { blue, green, red } = toLight(color);
  return LUMINANCE.blue * blue + LUMINANCE.green * green + LUMINANCE.red * red;
}

/** WCAG's contrast between two `#rrggbb`, from 1 to 21. */
export function getContrast(one: string, other: string): number {
  const [first, second] = [getLuminance(one), getLuminance(other)];
  return (Math.max(first, second) + GLARE) / (Math.min(first, second) + GLARE);
}

/** Black or white letters, whichever is further from a `#rrggbb`: 4.5 at least, on any color. */
export function getReadableInk(color: string): "#000000" | "#ffffff" {
  return getContrast(color, "#000000") > getContrast(color, "#ffffff") ? "#000000" : "#ffffff";
}

/** `share` of one `#rrggbb` over another. */
export function mixColors(over: string, under: string, share: number): string {
  const top = toChannels(over);
  const bottom = toChannels(under);

  const mix = (name: keyof Channels) =>
    Math.round((top[name] * share + bottom[name] * (1 - share)) * MAX_CHANNEL)
      .toString(HEX)
      .padStart(2, "0");

  return `#${mix("red")}${mix("green")}${mix("blue")}`;
}
