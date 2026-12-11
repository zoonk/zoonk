/** The rows are date-only, so windows are counted in calendar days ending on `lastDay`. */
export function getRollingDateWindowStarts({ days, lastDay }: { days: number; lastDay: Date }) {
  const currentPeriodStart = addDays({ date: lastDay, days: 1 - days });
  const previousPeriodStart = addDays({ date: currentPeriodStart, days: -days });

  return { currentPeriodStart, previousPeriodStart };
}

function addDays({ date, days }: { date: Date; days: number }) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + days));
}
