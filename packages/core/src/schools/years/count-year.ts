import { countYear } from "../places/calendar";
import { ruleFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";

/** What the law asks of a grade's year and what this one gives, by how long the school says a day is. */
export function countSchoolYear({ grade, rules }: { grade: string; rules: YearRules }) {
  const minutesADay = ruleFor({ grade, rules: rules.dayLength, stages: rules.stages })?.minutes;

  return countYear({ grade, minutesADay: minutesADay ?? 0, rules }).filter(
    ({ unit }) => minutesADay || unit === "days" || unit === "sessions",
  );
}
