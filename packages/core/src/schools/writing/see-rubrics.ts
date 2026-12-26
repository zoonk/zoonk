import { WRITING_KINDS } from "@zoonk/ai/tasks/schools/writing-task-schema";
import { foundRow } from "@zoonk/db";
import { SHARED_LIBRARY } from "@zoonk/db/school-models";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { findCurriculum } from "../places/curricula-for";
import { readName } from "../places/read-name";
import { readAssignmentContent } from "../work/assignment-content";
import { readClassToGive } from "../work/given-to";
import { rubricPointSchema } from "./rubric-point";
import { listRubricPoints } from "./rubrics";

/** How far back a teacher's own rubric is looked for, in texts they gave. */
const RECENT = 20;

const rubricsSchema = z.object({
  /** The last rubric this teacher wrote themselves, by the text it was for. */
  own: z.object({ points: z.array(rubricPointSchema), title: z.string() }).nullable(),
  ready: z.array(z.object({ kind: z.enum(WRITING_KINDS), points: z.array(rubricPointSchema) })),
});

export type Rubrics = z.output<typeof rubricsSchema>;

function toKey(points: readonly { criterion: string; description: string }[]): string {
  return JSON.stringify(points.map(({ criterion, description }) => [criterion, description]));
}

async function findOwn({
  classSubjectId,
  db,
  personId,
  readyKeys,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  personId: string;
  readyKeys: ReadonlySet<string>;
}): Promise<Rubrics["own"]> {
  const given = await db.query.assignments.findMany({
    limit: RECENT,
    orderBy: { createdAt: "desc" },
    where: { classSubjectId, givenById: personId, kind: "writing" },
  });

  const own = given
    .map(({ content, title }) => ({
      points: readAssignmentContent({ content, kind: "writing" }).rubric.map(
        ({ id: _id, ...point }) => point,
      ),
      title: title ?? "",
    }))
    .find(({ points }) => points.length > 0 && !readyKeys.has(toKey(points)));

  return own ?? null;
}

/** What a text can be read for in this class: ours for each kind at their age, and the teacher's own. */
export const seeRubrics = defineSchoolRead({
  area: "work",
  forChangers: true,
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeRubrics",
  output: rubricsSchema,
  run: async ({ actor, db, now, school, target }, { classSubjectId }) => {
    const given = await readClassToGive({ classId: target.classId ?? "", db, now, school });
    const { ageOf, rules, schoolClass, today } = given;
    // A class of several grades writes for its oldest, as it does with everything it's given.
    const [grade = ""] = schoolClass.gradeKeys.toSorted(
      (a, b) => (ageOf(b) ?? 0) - (ageOf(a) ?? 0),
    );

    const age = ageOf(grade);
    const { languages } = rules;
    const [language = "en"] = languages;

    if (age === null) {
      return { own: null, ready: [] };
    }

    const { subjectKey: subject } = foundRow(
      await db.query.classSubjects.findFirst({ where: { id: classSubjectId } }),
    );

    const kinds = WRITING_KINDS.map((kind) => ({ kind, points: listRubricPoints({ age, kind }) }));
    const publisherId = findCurriculum({ day: today, grade, place: rules, subject });

    const items = await db.query.curriculumItems.findMany({
      columns: { code: true },
      where: {
        code: { in: kinds.flatMap(({ points }) => points.flatMap(({ codes }) => codes)) },
        framework: { publisherId: publisherId ?? "" },
        gradeKeys: { arrayContains: [grade] },
        schoolId: SHARED_LIBRARY,
        subjectKeys: { arrayContains: [subject] },
      },
    });

    const asked = new Set(items.map(({ code }) => code));

    const ready = kinds.map(({ kind, points }) => ({
      kind,
      points: points.map(({ codes, criterion, description, steps }) => ({
        code: codes.find((code) => asked.has(code)) ?? null,
        criterion: readName({ language, languages, name: criterion }),
        description: readName({ language, languages, name: description }),
        steps: steps.map((name) => readName({ language, languages, name })),
      })),
    }));

    return {
      own: await findOwn({
        classSubjectId,
        db,
        personId: actor.personId,
        readyKeys: new Set(ready.map(({ points }) => toKey(points))),
      }),
      ready,
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
