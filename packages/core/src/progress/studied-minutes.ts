const SECONDS_PER_MINUTE = 60;

/** Any study counts, so time under a minute shows as one rather than 0. */
export function toStudiedMinutes(seconds: number): number {
  return seconds > 0 ? Math.max(1, Math.floor(seconds / SECONDS_PER_MINUTE)) : 0;
}
