import { isJsonObject } from "@zoonk/utils/json";
import { toIsoDate } from "../../plans/path/plan-date";

export function readExamYear(details: unknown): number | null {
  const year = isJsonObject(details) ? details.examYear : null;
  return typeof year === "number" && Number.isInteger(year) ? year : null;
}

const MONTHS_PER_YEAR = 12;

export function readExamMonth(details: unknown): number | null {
  const month = isJsonObject(details) ? details.examMonth : null;

  return typeof month === "number" &&
    Number.isInteger(month) &&
    month >= 1 &&
    month <= MONTHS_PER_YEAR
    ? month
    : null;
}

export function getNamedMonthStart({
  details,
  from,
}: {
  details: unknown;
  from: string;
}): string | null {
  const month = readExamMonth(details);
  const year = readExamYear(details);

  if (month === null || year === null) {
    return null;
  }

  const start = toIsoDate(new Date(Date.UTC(year, month - 1, 1)));
  return start > from ? start : null;
}
