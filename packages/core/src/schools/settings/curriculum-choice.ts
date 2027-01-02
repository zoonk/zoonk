import { findCurriculum } from "../places/curricula-for";
import { rulesFor } from "../places/rule-for";
import { type YearRules } from "../places/year-schema";

type Choice = YearRules["curricula"][number];
export type FollowedCurriculum = { curriculum: string | null; grade: string; subject: string };

/** What every subject follows in every grade that has it, on the year's first day. */
export function listFollowed(
  rules: Pick<YearRules, "curricula" | "stages" | "starts" | "subjects">,
): FollowedCurriculum[] {
  return rules.stages
    .flatMap(({ grades }) => grades)
    .flatMap(({ key: grade }) =>
      rulesFor({ grade, rules: rules.subjects, stages: rules.stages }).map(({ key: subject }) => ({
        curriculum: findCurriculum({ day: rules.starts, grade, place: rules, subject }),
        grade,
        subject,
      })),
    );
}

/** The choices written again from what each subject follows, one for each group of grades. */
function toChoices(followed: readonly FollowedCurriculum[]): Choice[] {
  const bySubject = Map.groupBy(followed, ({ subject }) => subject);

  const choices = [...bySubject].flatMap(([subject, rows]) =>
    [...Map.groupBy(rows, ({ curriculum }) => curriculum)].flatMap(([curriculum, group]) => {
      const grades = group.length === rows.length ? undefined : group.map(({ grade }) => grade);
      return curriculum ? [{ for: grades, framework: curriculum, subject }] : [];
    }),
  );

  const alike = Map.groupBy(choices, (choice) => JSON.stringify([choice.framework, choice.for]));

  return [...alike.values()].flatMap((group) => {
    const [first] = group;

    return first
      ? [
          {
            for: first.for,
            framework: first.framework,
            subjects: group.map(({ subject }) => subject),
          },
        ]
      : [];
  });
}

/** The year's choices once some subjects follow another curriculum in some grades, or none. */
export function chooseCurricula({
  chosen,
  rules,
}: {
  chosen: readonly FollowedCurriculum[];
  rules: Pick<YearRules, "curricula" | "stages" | "starts" | "subjects">;
}): Choice[] {
  return toChoices(
    listFollowed(rules).map(
      (row) =>
        chosen.find(({ grade, subject }) => grade === row.grade && subject === row.subject) ?? row,
    ),
  );
}
