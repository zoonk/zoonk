/** Whether somebody is out that day. Coming back clears it, in the morning of the day they're due or when it's said. */
export function isAwayOn(day: Date, { awayFrom }: { awayFrom: Date | null }): boolean {
  return awayFrom !== null && awayFrom <= day;
}

/** The same, for whoever is there that day. */
export function hereOn(day: Date) {
  return { OR: [{ awayFrom: null }, { awayFrom: { gt: day } }] };
}
