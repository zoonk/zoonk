import { type OpenedYear, openYear } from "../places/open-year";
import { type SchoolChanges } from "../places/place-schema";
import { type YearRules } from "../places/year-schema";

type Dates = { ends: string; starts: string };

function open(input: { changes?: SchoolChanges; code: string; dates?: Dates; year: number }) {
  const opened: OpenedYear = openYear(input);

  if (!opened.ok) {
    throw new Error(`The year of ${input.code} doesn't open: ${opened.issues.join(", ")}`);
  }

  return opened.rules;
}

/** The year a school that opens today is in, or the next one when it's between two. */
export function findFirstYear({
  changes,
  place,
  today,
}: {
  changes?: SchoolChanges;
  place: string;
  today: string;
}): YearRules {
  const thisYear = Number(today.slice(0, "YYYY".length));

  const [last, current, next] = [thisYear - 1, thisYear, thisYear + 1].map((year) =>
    open({ changes, code: place, year }),
  );

  const found = [last, current, next].find((rules) => rules && rules.ends >= today);

  if (!found) {
    throw new Error(`${place} has no year on ${today}`);
  }

  return found;
}

/** "2027", or "2026–27" when it crosses into another. */
export function nameYear({ ends, starts }: Dates): string {
  const [first, last] = [starts, ends].map((day) => day.slice(0, "YYYY".length));
  return first === last || !last ? (first ?? "") : `${first}–${last.slice(2)}`;
}
