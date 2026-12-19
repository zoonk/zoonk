type Stop = readonly [nm: number, ...values: number[]];

/* oxlint-disable eslint/no-magic-numbers -- Dan Bruton's wavelength-to-color stops, in nanometres. */

/** Red, green and blue as visible light runs from violet to deep red. */
const CHANNEL_STOPS: readonly Stop[] = [
  [380, 1, 0, 1],
  [440, 0, 0, 1],
  [490, 0, 1, 1],
  [510, 0, 1, 0],
  [580, 1, 1, 0],
  [645, 1, 0, 0],
  [780, 1, 0, 0],
];

/** Eyes see the ends of the spectrum dimmer, so its first and last stretches fade. */
const BRIGHTNESS_STOPS: readonly Stop[] = [
  [380, 0.3],
  [420, 1],
  [700, 1],
  [780, 0.3],
];

/* oxlint-enable eslint/no-magic-numbers */

const GAMMA = 0.8;
const CHANNEL_MAX = 255;

function interpolate(stops: readonly Stop[], nm: number): number[] {
  const after = stops.findIndex(([at]) => at >= nm);
  const upper = stops[Math.max(after, 1)] ?? stops.at(-1);
  const lower = stops[Math.max(after, 1) - 1] ?? upper;

  if (!lower || !upper) {
    return [];
  }

  const [from, ...start] = lower;
  const [to, ...end] = upper;
  const share = to === from ? 0 : Math.min(1, Math.max(0, (nm - from) / (to - from)));

  return start.map((value, index) => value + ((end[index] ?? value) - value) * share);
}

/**
 * The sRGB color of a wavelength of visible light, so every platform draws the same violet, teal or
 * red for the same line, and a line's color always matches its place on the strip.
 */
export function spectralColor(nm: number): string {
  const [brightness = 1] = interpolate(BRIGHTNESS_STOPS, nm);

  const [red, green, blue] = interpolate(CHANNEL_STOPS, nm).map((share) =>
    Math.round(CHANNEL_MAX * (share * brightness) ** GAMMA),
  );

  return `rgb(${red} ${green} ${blue})`;
}
