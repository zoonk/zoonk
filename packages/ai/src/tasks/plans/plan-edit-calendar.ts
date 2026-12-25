import { toIsoDay } from "@zoonk/utils/calendar-day";

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/u;
export type DateOperation = { kind: "setTargetDate"; targetDate: string };

function isValidDate(value: string | null): value is string {
  return (
    value !== null && ISO_DATE.test(value) && toIsoDay(new Date(`${value}T00:00:00Z`)) === value
  );
}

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
  return goalKind === "exam" && isValidDate(date) && date > today
    ? { kind: "setTargetDate", targetDate: date }
    : null;
}
