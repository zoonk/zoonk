export const MAX_PLAN_DAYS = 3650;

/** Moves a "YYYY-MM-DD" label by whole days at UTC, so the browser and the server agree. */
function addDays(isoDate: string, days: number): string {
  const [year = 0, month = 1, day = 1] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

export function getTargetDateBounds(today: string): { max: string; min: string } {
  return { max: addDays(today, MAX_PLAN_DAYS), min: addDays(today, 1) };
}
