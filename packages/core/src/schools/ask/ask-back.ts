import { type z } from "zod";
import { type QueryContext, type askBackSchema } from "./query-answer";
import { listGraded, listNumbers } from "./question-facts";

type AskBack = z.output<typeof askBackSchema>;

const TIMES = ["today", "thisWeek", "lastWeek", "thisMonth", "year"] as const;

/** Each choice is the whole question with only what was missing put in, so choosing asks no model again. */
export function askBack({ facts, query, say }: QueryContext, gap: AskBack["gap"]): AskBack {
  const { classes, grades } = facts;
  const graded = facts.areas.results ? classes : listGraded(facts);

  const subjects = new Map(
    graded
      .filter(({ id }) => query.classIds.length === 0 || query.classIds.includes(id))
      .flatMap((one) => one.subjects)
      .map(({ key, name }) => [key, name]),
  );

  const places = facts.areas.results
    ? grades.map(({ key, name }) => ({
        key,
        name: say(name),
        query: { ...query, gradeKeys: [key] },
      }))
    : classes.map(({ id, name }) => ({ key: id, name, query: { ...query, classIds: [id] } }));

  const choices = {
    number: listNumbers(facts).map((number) => ({
      key: number,
      name: null,
      query: { ...query, number },
    })),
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
