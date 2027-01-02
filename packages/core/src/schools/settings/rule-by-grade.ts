import { type Stage } from "../places/place-schema";
import { ruleFor } from "../places/rule-for";

type Reaching = { for?: string[] };

function listGrades(stages: Stage[]): string[] {
  return stages.flatMap(({ grades }) => grades.map(({ key }) => key));
}

function withoutReach<Rule extends Reaching>({ for: _reach, ...rule }: Rule): Omit<Rule, "for"> {
  return rule;
}

/**
 * A rule for some grades, with every other grade keeping the one it had. Rules are written again one for
 * each group of grades that share it, so a change never leaves one behind that reaches nobody.
 */
export function setRuleForGrades<Rule extends Reaching>({
  grades,
  rule,
  rules,
  stages,
}: {
  grades: readonly string[];
  /** Null takes the rule away from these grades. */
  rule: Rule | null;
  rules: Rule[];
  stages: Stage[];
}): Rule[] {
  const every = listGrades(stages);

  const byGrade = every.flatMap((grade) => {
    const own = grades.includes(grade) ? rule : ruleFor({ grade, rules, stages });
    return own ? [{ grade, own }] : [];
  });

  const alike = Map.groupBy(byGrade, ({ own }) => JSON.stringify(withoutReach(own)));

  return [...alike.values()].flatMap((group): Rule[] => {
    const [first] = group;

    if (!first) {
      return [];
    }

    return group.length === every.length
      ? [{ ...first.own, for: undefined }]
      : [{ ...first.own, for: group.map(({ grade }) => grade) }];
  });
}

/** Grades that share a set of rules, in the school's own order. */
export function groupGrades({
  stages,
  toRules,
}: {
  stages: Stage[];
  toRules: (grade: string) => unknown;
}): string[][] {
  return [...Map.groupBy(listGrades(stages), (grade) => JSON.stringify(toRules(grade))).values()];
}
