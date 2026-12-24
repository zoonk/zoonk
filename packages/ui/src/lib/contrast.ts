const CHANNEL_MAX = 255;
const LINEAR_THRESHOLD = 0.04045;
const LINEAR_SCALE = 12.92;
const GAMMA_OFFSET = 0.055;
const GAMMA_SCALE = 1.055;
const GAMMA = 2.4;
const RED_WEIGHT = 0.2126;
const GREEN_WEIGHT = 0.7152;
const BLUE_WEIGHT = 0.0722;
const FLARE = 0.05;

function linear(channel: number): number {
  const value = channel / CHANNEL_MAX;

  return value <= LINEAR_THRESHOLD
    ? value / LINEAR_SCALE
    : ((value + GAMMA_OFFSET) / GAMMA_SCALE) ** GAMMA;
}

export function luminance({
  blue,
  green,
  red,
}: {
  blue: number;
  green: number;
  red: number;
}): number {
  return RED_WEIGHT * linear(red) + GREEN_WEIGHT * linear(green) + BLUE_WEIGHT * linear(blue);
}

/** The point at which white and black have equal contrast on the same surface. */
const CROSSOVER = Math.sqrt((1 + FLARE) * FLARE) - FLARE;

export function inkOn(color: string) {
  const [red = 0, green = 0, blue = 0] = (color.match(/[a-f\d]{2}/giu) ?? []).map((pair) =>
    Number.parseInt(pair, 16),
  );

  return luminance({ blue, green, red }) > CROSSOVER ? "#000" : "#fff";
}

export function contrastBetween(one: number, two: number) {
  return (Math.max(one, two) + FLARE) / (Math.min(one, two) + FLARE);
}
