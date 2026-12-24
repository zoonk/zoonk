import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type YearRules } from "../places/year-schema";

type Term = YearRules["terms"][number];

const DAYS_TO_CLOSE = 6;

/** A term is closed in its last week, or whenever after it. */
export function isTermEnding({ term: { ends }, today }: { term: Term; today: string }): boolean {
  return addIsoDays({ day: ends, days: -DAYS_TO_CLOSE }) <= today;
}

/** The term a day is in, or between two, the one that just ended: its marks are what's being finished. */
export function findCurrentTerm({
  terms,
  today,
}: {
  terms: readonly Term[];
  today: string;
}): Term | null {
  return terms.findLast(({ starts }) => starts <= today) ?? terms[0] ?? null;
}
