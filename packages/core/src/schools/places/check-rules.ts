import { findPlace } from "./find-place";
import { type BrokenRule, findBrokenRules } from "./lawful-changes";
import { type SchoolChanges } from "./place-schema";
import { type YearRules, yearRulesSchema } from "./year-schema";

type RulesCheck =
  | { broken: BrokenRule | null; status: "invalid" }
  | { rules: YearRules; status: "ready" };

/** A year's rules with a change on them, once they hold together and stay at or over the place's law. */
export function checkYearRules({
  change,
  rules,
}: {
  change: Partial<YearRules>;
  rules: YearRules;
}): RulesCheck {
  const parsed = yearRulesSchema.safeParse({ ...rules, ...change });

  if (!parsed.success) {
    return { broken: null, status: "invalid" };
  }

  const { attendance, minimums, passing, scales, stages } = parsed.data;
  const official = findPlace({ code: rules.place });
  const chosen = { ...official, attendance, minimums, passing, scales, stages };
  const [broken] = findBrokenRules({ chosen, official });
  return broken ? { broken, status: "invalid" } : { rules: parsed.data, status: "ready" };
}

/** The same change for the years to come, as the school's own word on its place. */
export function toSchoolChanges(change: Partial<YearRules>): SchoolChanges {
  const { attendance, curricula, passing, reportCard, scales } = change;

  return {
    ...(attendance && { attendance }),
    ...(curricula && { curricula }),
    ...(passing && { passing }),
    ...(reportCard && { reportCard }),
    ...(scales && { scales }),
  };
}
