/**
 * How long until the page should read its day again, or null to stop. While both clocks agree the
 * day is on, the sooner of their two ends wins: a prefetched page keeps the time the server read it.
 * Once either says the day ended, the page reads at once, then goes by that fresh read alone, so a
 * fast browser clock or a day that's long over costs one read and never a loop.
 */
export function getDayEndWait({
  dayEndsAt,
  now,
  readAfterEnd,
  readAt,
}: {
  dayEndsAt: number;
  now: number;
  readAfterEnd: boolean;
  readAt: number;
}): number | null {
  const serverWait = dayEndsAt - readAt;
  const browserWait = dayEndsAt - now;

  if (serverWait > 0 && browserWait > 0) {
    return Math.min(serverWait, browserWait);
  }

  if (!readAfterEnd) {
    return 0;
  }

  return serverWait > 0 ? serverWait : null;
}
