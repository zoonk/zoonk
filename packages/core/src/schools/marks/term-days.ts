import { addIsoDays } from "@zoonk/utils/calendar-day";
import { toInstant } from "../day/school-time";
import { type YearRules } from "../places/year-schema";

type Term = YearRules["terms"][number];

const DAYS_TO_CLOSE = 6;
const MIDNIGHT = "00:00";

/** A term's moments: its days are the school's own, from midnight there to the midnight after its last one. */
export function getTermSpan({
  term: { ends, starts },
  timeZone,
}: {
  term: Pick<Term, "ends" | "starts">;
  timeZone: string;
}): { after: Date; from: Date } {
  return {
    after: toInstant({ day: addIsoDays({ day: ends, days: 1 }), time: MIDNIGHT, timeZone }),
    from: toInstant({ day: starts, time: MIDNIGHT, timeZone }),
  };
}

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
