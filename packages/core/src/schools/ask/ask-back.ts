import { type z } from "zod";
import { listPlanned } from "./find-plans";
import { type QueryContext, type askBackSchema } from "./query-answer";
import { listGraded, listKinds } from "./question-facts";

type AskBack = z.output<typeof askBackSchema>;

/** What "how is 6A?" may be about. The rest are asked for in so many words. */
const ABOUT = new Set(["attendance", "away", "grades", "plans", "questionsRight", "students"]);
const TIMES = ["today", "thisWeek", "lastWeek", "thisMonth", "year"] as const;

/** Each choice is the whole question with only what was missing put in, so choosing asks no model again. */
export function askBack({ facts, query, say }: QueryContext, gap: AskBack["gap"]): AskBack {
  const { classes, grades } = facts;

  const isInGrades = (gradeKeys: readonly string[]) =>
    query.gradeKeys.length === 0 || gradeKeys.some((key) => query.gradeKeys.includes(key));

  const graded = facts.areas.results ? classes : listGraded(facts);

  const subjects = new Map(
    graded
      .filter(
        ({ gradeKeys, id }) =>
          (query.classIds.length === 0 || query.classIds.includes(id)) && isInGrades(gradeKeys),
      )
      .flatMap((one) => one.subjects)
      .map(({ key, name }) => [key, name]),
  );

  const isPlans = query.kind === "nextFree" || query.kind === "plans";

  const inPlans = listPlanned(facts).filter(({ gradeKeys }) => isInGrades(gradeKeys));

  const places =
    facts.areas.results && !isPlans
      ? grades.map(({ key, name }) => ({
          key,
          name: say(name),
          query: { ...query, gradeKeys: [key] },
        }))
      : (isPlans ? inPlans : classes).map(({ id, name }) => ({
          key: id,
          name,
          query: { ...query, classIds: [id] },
        }));

  const choices = {
    kind: listKinds(facts)
      .filter((kind) => ABOUT.has(kind))
      .map((kind) => ({ key: kind, name: null, query: { ...query, kind } })),
    subject: [...subjects].map(([key, name]) => ({
      key,
      name: say(name),
      query: { ...query, subjectKeys: [key] },
    })),
    when: TIMES.map((when) => ({ key: when, name: null, query: { ...query, when } })),
    where: places,
  };

  return { choices: choices[gap], gap, is: "askBack" };
}
