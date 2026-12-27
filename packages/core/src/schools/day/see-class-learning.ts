import { sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readInClassNow } from "../attendance/expected-students";
import { listKeptSkills } from "../tests/kept-skills";
import { listRunningTries } from "../tests/list-running-tries";
import { type LatestAnswer, type StuckGroup, findStuckGroups } from "./find-groups";
import { type GivenChoice, readGivenChoice } from "./read-given-choice";

/** The class's latest work stands for the unit it's in. */
const UNIT_DAYS = 45;
const UNIT_WORK = 20;
const STUCK_DAYS = 14;
const MOST_SKILLS = 12;

const skillStateSchema = z.enum(["full", "half", "empty"]).meta({ id: "SkillState" });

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
  /** The skills of the unit the class is in. */
  skills: z.array(z.object({ id: z.string(), name: z.string() })),
  /** By person, one for each skill: knows it, is learning it, or nothing yet. */
  students: z.record(z.string(), z.array(skillStateSchema)),
});

async function listUnitSkills({
  assignmentIds,
  db,
}: {
  assignmentIds: string[];
  db: SchoolsDb;
}): Promise<string[]> {
  const rows = (
    await db.execute<{ first: Date; skillId: string }>(sql`
    SELECT skill_id AS "skillId", min(answered_at) AS first
    FROM work_answers
    WHERE assignment_id = ANY(${sql.param(assignmentIds)}::uuid[]) AND skill_id IS NOT NULL
      AND verdict IN ('right', 'wrong')
    GROUP BY skill_id
    ORDER BY max(answered_at) DESC
    LIMIT ${MOST_SKILLS}`)
  ).rows;

  return rows
    .toSorted((a, b) => a.first.getTime() - b.first.getTime())
    .map(({ skillId }) => skillId);
}

const pickedSchema = z.object({ given: z.object({ selectedIndex: z.int() }) });

async function listLatestAnswers({
  assignmentIds,
  db,
  now,
  personIds,
  school,
  since,
  skillIds,
  teaches,
}: {
  assignmentIds: string[];
  db: SchoolsDb;
  now: Date;
  personIds: string[];
  school: SchoolFacts;
  since: Date;
  skillIds: string[];
  teaches: boolean;
}): Promise<LatestAnswer[]> {
  const running = await listRunningTries({
    db,
    now,
    school,
    teaches,
    where: { id: { in: assignmentIds } },
  });

  const rows = (
    await db.execute<Omit<LatestAnswer, "picked"> & { answer: unknown }>(sql`
    SELECT person_id AS "personId", skill_id AS "skillId", assignment_id AS "assignmentId",
      question_key AS "questionKey", answered_at AS "answeredAt", verdict = 'right' AS "isRight", answer
    FROM (
      SELECT *, row_number() OVER (
        PARTITION BY person_id, skill_id ORDER BY answered_at DESC, id DESC
      ) AS place
      FROM work_answers
      WHERE assignment_id = ANY(${sql.param(assignmentIds)}::uuid[]) AND answered_at > ${since}::timestamp
        AND skill_id = ANY(${sql.param(skillIds)}::uuid[]) AND person_id = ANY(${sql.param(personIds)}::uuid[])
        AND verdict IN ('right', 'wrong') AND work_id <> ALL(${sql.param(running)}::uuid[])
    ) latest
    WHERE place <= 2`)
  ).rows;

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

  const given = await db.query.assignments.findMany({
    columns: { createdAt: true, enrollmentIds: true },
    where: {
      classSubjectId,
      createdAt: { gt: since },
      enrollmentIds: { ne: [] },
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
  complete: async ({ skills, ...learning }) => {
    const rows = await getSkillNameRows(skills.map(({ id }) => id));
    const names = new Map(rows.map(({ id, name }) => [id, name]));
    return { ...learning, skills: skills.map(({ id }) => ({ id, name: names.get(id) ?? "" })) };
  },
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassLearning",
  output: learningSchema,
  run: async ({ db, now, school, target, teaches }, { classSubjectId }) => {
    const sinceDays = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);

    const classId = target.classId ?? "";

    const enrollments = await db.query.enrollments.findMany({
      columns: { id: true, personId: true },
      where: await readInClassNow({ classId, db, now, school }),
    });

    const work = await db.query.assignments.findMany({
      columns: { id: true },
      limit: UNIT_WORK,
      orderBy: { createdAt: "desc" },
      where: {
        classId: target.classId ?? "",
        classSubjectId,
        createdAt: { gt: sinceDays(UNIT_DAYS) },
      },
    });

    const assignmentIds = work.map(({ id }) => id);
    const skillIds = await listUnitSkills({ assignmentIds, db });
    const personIds = enrollments.map(({ personId }) => personId);

    if (skillIds.length === 0 || personIds.length === 0) {
      return { group: null, skills: [], students: {} };
    }

    const masteries = await db.query.masteries.findMany({
      columns: { personId: true, skillId: true, state: true },
      where: { personId: { in: [...personIds] }, skillId: { in: [...skillIds] } },
    });

    const kept = await listKeptSkills({ db, now, personIds, school, teaches });
    const isKept = new Set(kept.map(({ personId, skillId }) => `${personId}:${skillId}`));

    const stateOf = new Map(
      masteries
        .filter(({ personId, skillId }) => !isKept.has(`${personId}:${skillId}`))
        .map(({ personId, skillId, state }) => [`${personId}:${skillId}`, state]),
    );

    const answers = await listLatestAnswers({
      assignmentIds,
      db,
      now,
      personIds,
      school,
      since: sinceDays(STUCK_DAYS),
      skillIds,
      teaches,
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
      skills: skillIds.map((id) => ({ id, name: "" })),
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
