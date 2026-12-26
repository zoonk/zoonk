import { type ParsedPlaceFile } from "./place-file-schema";
import { type Stage } from "./place-schema";

type Reaching = { for?: string[] };

/** A rule for stages the school doesn't teach is nobody's there. One for some it does keeps those. */
function trimList<Rule extends Reaching>(
  rules: readonly Rule[],
  taught: ReadonlySet<string>,
): Rule[] {
  return rules.flatMap((rule) => {
    if (!rule.for) {
      return [rule];
    }

    const reach = rule.for.filter((key) => taught.has(key));
    return reach.length > 0 ? [{ ...rule, for: reach }] : [];
  });
}

type Rules = Pick<
  Required<ParsedPlaceFile>,
  "attendance" | "curricula" | "minimums" | "passing" | "scales" | "subjects"
> &
  Pick<ParsedPlaceFile, "dayLength">;

/** A place's rules for a school that teaches only some of its grades, such as 6th to 9th. */
export function trimRules<Place extends Rules>(place: Place, stages: readonly Stage[]): Place {
  const taught = new Set(
    stages.flatMap(({ grades, key }) => [key, ...grades.map((grade) => grade.key)]),
  );

  const { attendance } = place;

  return {
    ...place,
    attendance: {
      ...attendance,
      inMark: trimList(attendance.inMark, taught),
      minimums: trimList(attendance.minimums, taught),
      taken: trimList(attendance.taken, taught),
    },
    curricula: trimList(place.curricula, taught),
    dayLength: trimList(place.dayLength ?? [], taught),
    minimums: trimList(place.minimums, taught),
    passing: trimList(place.passing, taught),
    scales: trimList(place.scales, taught),
    subjects: trimList(place.subjects, taught),
  };
}
