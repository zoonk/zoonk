const PALEST = 12;
const DEEPEST = 85;

/** From pale to deep, the first step first, however many there are. */
export function getTint(index: number, count: number): string {
  const share = PALEST + ((DEEPEST - PALEST) * index) / Math.max(count - 1, 1);
  return `color-mix(in oklab, var(--success) ${share}%, var(--background))`;
}
