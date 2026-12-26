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

export function contrastBetween(one: number, two: number) {
  return (Math.max(one, two) + FLARE) / (Math.min(one, two) + FLARE);
}
