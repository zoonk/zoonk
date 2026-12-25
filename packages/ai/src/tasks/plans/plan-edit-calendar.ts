export type DateOperation = { kind: "setTargetDate"; targetDate: string };

/** Only an exam has a date, and it can only move to a day ahead. */
export function toDateOperation({
  date,
  goalKind,
  today,
}: {
  date: string | null;
  goalKind: string;
  today: string;
}): DateOperation | null {
  return goalKind === "exam" && date !== null && date > today
    ? { kind: "setTargetDate", targetDate: date }
    : null;
}
