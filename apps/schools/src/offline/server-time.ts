/** What the server's clock says less this page's own, which only counts up. */
let ahead = Number.NEGATIVE_INFINITY;

/**
 * The server's clock, each time it says it. An answer takes a moment to get here, so whatever puts the clock
 * furthest ahead is the closest, and an old page shown again never sets it back.
 */
export function hearServerTime(now: string): void {
  ahead = Math.max(ahead, new Date(now).getTime() - performance.now());
}

/** Now by the server's clock, for ordering what's said here with what's said on another device. */
export function getServerTime(): string {
  return new Date(performance.now() + ahead).toISOString();
}
