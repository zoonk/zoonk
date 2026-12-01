/**
 * How long until the page should read its day again, or null when the server already read a day that
 * ended. A prefetched or restored page keeps the time the server read it, so the browser's clock sets
 * the wait while it agrees the day is still on; a browser clock past the day's end defers to the
 * server's read, so one that runs fast reads early once and then on time, never in a loop.
 */
export function getDayEndWait({
  dayEndsAt,
  now,
  readAt,
}: {
  dayEndsAt: number;
  now: number;
  readAt: number;
}): number | null {
  const serverWait = dayEndsAt - readAt;

  if (serverWait <= 0) {
    return null;
  }

  const browserWait = dayEndsAt - now;
  return browserWait > 0 ? Math.min(serverWait, browserWait) : serverWait;
}
