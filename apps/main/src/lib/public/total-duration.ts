export const MINUTES_PER_HOUR = 60;

/** Whole minutes under an hour, whole hours past one. */
export function roundTotalMinutes(minutes: number): number {
  const rounded = Math.round(minutes);

  return rounded < MINUTES_PER_HOUR
    ? rounded
    : Math.round(rounded / MINUTES_PER_HOUR) * MINUTES_PER_HOUR;
}
