import "server-only";
import { type SchoolQueryKind } from "@zoonk/ai/tasks/schools/school-query-words";
import { type z } from "zod";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { type SchoolAreas, getMyAreas, getMyClassAreas } from "../schools/my-schools";
import { listClassNames } from "./list-class-names";

type Listed = z.output<typeof listClassNames.output>;

export type QuestionClass = Listed["classes"][number] & { areas: SchoolAreas };

export type QuestionFacts = Omit<Listed, "classes"> & {
  /** What they may open of the whole school. */
  areas: SchoolAreas;
  /** Theirs, each with only the subjects they have there. */
  classes: QuestionClass[];
};

/** What this person's school has, as far as they reach. A question is read against it and answered from it. */
export async function readQuestionFacts(schoolId: string): Promise<SchoolAnswer<QuestionFacts>> {
  const answer = await askSchoolNow(listClassNames, { schoolId });

  if (answer.status !== "ready") {
    return answer;
  }

  const { classes, ...rest } = answer.data;

  const [areas, rights] = await Promise.all([
    getMyAreas({ schoolId }),
    getMyClassAreas({ classIds: classes.map(({ id }) => id), schoolId }),
  ]);

  return {
    data: {
      ...rest,
      areas,
      classes: classes.map((one) => {
        const { areas: ofClass = {}, subjectIds = [] } = rights[one.id] ?? {};

        return {
          ...one,
          areas: ofClass,
          subjects: one.subjects.filter(({ id }) => subjectIds === null || subjectIds.includes(id)),
        };
      }),
    },
    status: answer.status,
  };
}

/** Classes someone grades themselves. Whoever only reads grades has them class by class, on their own pages. */
export function listGraded({ classes }: Pick<QuestionFacts, "classes">): QuestionClass[] {
  return classes.filter(({ areas, subjects }) => areas.marks === "change" && subjects.length > 0);
}

/** What this person may ask about here. */
export function listKinds(facts: QuestionFacts): SchoolQueryKind[] {
  const { areas, classes } = facts;

  const some = (area: "attendance" | "people" | "teaching") =>
    classes.some((one) => one.areas[area]);

  const hasResults = areas.results !== undefined || listGraded(facts).length > 0;

  return [
    ...(some("attendance") ? (["attendance", "away"] as const) : []),
    ...(hasResults ? (["grades", "questionsRight"] as const) : []),
    ...(some("people") ? (["students"] as const) : []),
    ...(some("teaching") ? (["plans", "nextFree", "topic"] as const) : []),
    ...(areas.attendance === "change" && areas.people === "change"
      ? (["unexplained"] as const)
      : []),
    ...(areas.messages ? (["familiesWaiting"] as const) : []),
  ];
}
