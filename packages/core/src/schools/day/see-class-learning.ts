import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getSchoolDay } from "../access/school-day";
import { inClassOn } from "../attendance/expected-students";
import { type LatestAnswer, type StuckGroup, findStuckGroups } from "./find-groups";
import { type GivenChoice, readGivenChoice } from "./read-given-choice";

/** What the class has worked on lately stands for the unit it's in. */
const UNIT_DAYS = 45;
const STUCK_DAYS = 14;
const MOST_SKILLS = 12;

const learningSchema = z.object({
  /** One at a time: the largest group nobody has given new practice since. */
  group: z
    .object({
      /** What they all chose. Null when they missed the same skill in different ways. */
      choice: z
        .object({ misconception: z.string().nullable(), picked: z.string(), question: z.string() })
        .nullable(),
      personIds: z.array(z.string()),
      skillId: z.string(),
    })
    .nullable(),
  /** The unit's skills, in the order the class met them. */
  skillIds: z.array(z.string()),
  /** By person, one for each skill: knows it, is learning it, or nothing yet. */
  students: z.record(z.string(), z.array(z.enum(["full", "half", "empty"]))),
});
export type ClassLearning = z.output<typeof learningSchema>;

async function listUnitSkills({
  classSubjectId,
  db,
  since,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  since: Date;
}): Promise<string[]> {
  const rows = await db.$queryRaw<{ first: Date; skillId: string }[]>`
    SELECT answer.skill_id AS "skillId", min(answer.answered_at) AS first
    FROM work_answers answer
    JOIN assignments given ON given.id = answer.assignment_id
    WHERE given.class_subject_id = ${classSubjectId}::uuid AND answer.answered_at > ${since}::timestamp
      AND answer.skill_id IS NOT NULL AND answer.verdict IN ('right', 'wrong')
    GROUP BY answer.skill_id
    ORDER BY max(answer.answered_at) DESC
    LIMIT ${MOST_SKILLS}`;

  return rows
    .toSorted((a, b) => a.first.getTime() - b.first.getTime())
    .map(({ skillId }) => skillId);
}

const pickedSchema = z.object({ given: z.object({ selectedIndex: z.int() }) });

async function listLatestAnswers({
  classSubjectId,
  db,
  personIds,
  since,
  skillIds,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  personIds: string[];
  since: Date;
  skillIds: string[];
}): Promise<LatestAnswer[]> {
  const rows = await db.$queryRaw<(Omit<LatestAnswer, "picked"> & { answer: unknown })[]>`
    SELECT person_id AS "personId", skill_id AS "skillId", assignment_id AS "assignmentId",
      question_key AS "questionKey", answered_at AS "answeredAt", verdict = 'right' AS "isRight", answer
    FROM (
      SELECT answer.*, row_number() OVER (
        PARTITION BY answer.person_id, answer.skill_id ORDER BY answer.answered_at DESC, answer.id DESC
      ) AS place
      FROM work_answers answer
      JOIN assignments given ON given.id = answer.assignment_id
      WHERE given.class_subject_id = ${classSubjectId}::uuid AND answer.answered_at > ${since}::timestamp
        AND answer.skill_id = ANY(${skillIds}::uuid[]) AND answer.person_id = ANY(${personIds}::uuid[])
        AND answer.verdict IN ('right', 'wrong')
    ) latest
    WHERE place <= 2`;

  return rows.map(({ answer, ...row }) => ({
    ...row,
    picked: pickedSchema.safeParse(answer).data?.given.selectedIndex ?? null,
  }));
}

/** Leaves out who has been given practice since the answers that put them there. */
async function findNextGroup({
  classSubjectId,
  db,
  enrollmentOf,
  groups,
  since,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  enrollmentOf: ReadonlyMap<string, string>;
  groups: readonly StuckGroup[];
  since: Date;
}): Promise<StuckGroup | null> {
  if (groups.length === 0) {
    return null;
  }

  const given = await db.assignment.findMany({
    select: { createdAt: true, enrollmentIds: true },
    where: {
      classSubjectId,
      createdAt: { gt: since },
      enrollmentIds: { isEmpty: false },
      kind: "practice",
    },
  });

  return (
    groups.find(
      ({ answeredAt, personIds }) =>
        !given.some(
          ({ createdAt, enrollmentIds }) =>
            createdAt > answeredAt &&
            personIds.every((id) => enrollmentIds.includes(enrollmentOf.get(id) ?? "")),
        ),
    ) ?? null
  );
}

/** What each student of a class knows of the unit it's in, and who needs a hand with the same thing. */
export const seeClassLearning = defineSchoolRead({
  area: "learning",
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  name: "seeClassLearning",
  output: learningSchema,
  run: async ({ db, now, school, target }, { classSubjectId }) => {
    const sinceDays = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);

    const enrollments = await db.enrollment.findMany({
      select: { id: true, personId: true },
      where: inClassOn({
        classId: target.classId ?? "",
        day: getSchoolDay({ now, timeZone: school.timeZone }),
      }),
    });

    const skillIds = await listUnitSkills({ classSubjectId, db, since: sinceDays(UNIT_DAYS) });
    const personIds = enrollments.map(({ personId }) => personId);

    if (skillIds.length === 0 || personIds.length === 0) {
      return { group: null, skillIds: [], students: {} };
    }

    const masteries = await db.mastery.findMany({
      select: { personId: true, skillId: true, state: true },
      where: { personId: { in: personIds }, skillId: { in: skillIds } },
    });

    const stateOf = new Map(
      masteries.map(({ personId, skillId, state }) => [`${personId}:${skillId}`, state]),
    );

    const answers = await listLatestAnswers({
      classSubjectId,
      db,
      personIds,
      since: sinceDays(STUCK_DAYS),
      skillIds,
    });

    const group = await findNextGroup({
      classSubjectId,
      db,
      enrollmentOf: new Map(enrollments.map(({ id, personId }) => [personId, id])),
      groups: findStuckGroups({ answers, students: personIds.length }),
      since: sinceDays(STUCK_DAYS),
    });

    const choice: GivenChoice | null = group?.choice
      ? await readGivenChoice({ choice: group.choice, db })
      : null;

    return {
      group: group && { choice, personIds: group.personIds, skillId: group.skillId },
      skillIds,
      students: Object.fromEntries(
        personIds.map((personId) => [
          personId,
          skillIds.map((skillId) => {
            const state = stateOf.get(`${personId}:${skillId}`) ?? "new";

            if (state === "mastered" || state === "solid") {
              return "full" as const;
            }

            return state === "learning" ? ("half" as const) : ("empty" as const);
          }),
        ]),
      ),
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
