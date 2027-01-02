import { sql } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { listSkillsToPractice } from "../../library/items/practice-bank";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { pictureSkills } from "../library/skill-pictures";
import { NOT_ON_A_PATH, ON_A_PATH, readPathPlace } from "../paths/path-shape";
import { readLevelsInSubjects } from "../skills/read-skill-subjects";
import { listUncountedTries } from "../tests/list-uncounted-tries";
import { readClassToGive } from "../work/given-to";
import { getAgeToSuit, listStagesToAsk } from "../work/old-enough";
import { type LatestAnswer, findStuckGroups } from "./find-groups";
import { type GivenChoice, readGivenChoice } from "./read-given-choice";

/** The class's latest work stands for the unit it's in. */
const UNIT_DAYS = 45;
const UNIT_WORK = 20;
const STUCK_DAYS = 14;
const MOST_SKILLS = 12;

const groupSchema = z.object({
  /** How old the youngest of them is. */
  age: z.int().nullable(),
  /** What they all chose. Null when they missed the same skill in different ways. */
  choice: z
    .object({ misconception: z.string().nullable(), picked: z.string(), question: z.string() })
    .nullable(),
  /** There are questions on it for their age. Without any, what helps is teaching it again. */
  hasPractice: z.boolean(),
  personIds: z.array(z.string()),
  skillId: z.string(),
});

type Group = z.output<typeof groupSchema>;

async function findPractice(group: Group): Promise<Group> {
  const { age, skillId } = group;

  const askable =
    age === null
      ? null
      : await listSkillsToPractice({ skillIds: [skillId], stages: listStagesToAsk(age) });

  return { ...group, hasPractice: askable?.has(skillId) ?? false };
}

const learningSchema = z.object({
  /** Who needs a hand with the same thing and got no new practice since, the largest first. */
  groups: z.array(groupSchema),
  /** By person, the skills they need a hand with. Nobody else is here. */
  needs: z.record(z.string(), z.array(z.string())),
  /** The skills of the unit the class is in, in the order it met them, each with the picture of a lesson that teaches it. */
  skills: z.array(z.object({ id: z.string(), name: z.string(), picture: lessonIconSchema })),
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

const pickedSchema = z.union([
  z
    .object({ given: z.object({ selectedIndex: z.int() }) })
    .transform(({ given }) => given.selectedIndex),
  // A lesson's screens say what kind of answer they take.
  z
    .object({ given: z.object({ kind: z.string() }), picked: z.string() })
    .transform(({ picked }) => picked),
]);

/** What each student said the last time they were asked about each of these, in the last two weeks. */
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
  const uncounted = await listUncountedTries({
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
      SELECT *, rank() OVER (PARTITION BY person_id, skill_id ORDER BY answered_at DESC) AS place
      FROM work_answers
      WHERE assignment_id = ANY(${sql.param(assignmentIds)}::uuid[]) AND answered_at > ${since}::timestamp
        AND skill_id = ANY(${sql.param(skillIds)}::uuid[]) AND person_id = ANY(${sql.param(personIds)}::uuid[])
        AND verdict IN ('right', 'wrong') AND work_id <> ALL(${sql.param(uncounted)}::uuid[])
    ) latest
    WHERE place = 1`)
  ).rows;

  return rows.map(({ answer, ...row }) => ({
    ...row,
    picked: pickedSchema.safeParse(answer).data ?? null,
  }));
}

/** Whether each of these has been given practice since the answers that say they need it. */
async function readHelped({
  classSubjectId,
  db,
  enrollmentOf,
  since,
}: {
  classSubjectId: string;
  db: SchoolsDb;
  enrollmentOf: ReadonlyMap<string, string>;
  since: Date;
}): Promise<
  (needs: { answeredAt: Date; personIds: readonly string[]; skillId: string }) => boolean
> {
  const given = await db.query.assignments.findMany({
    columns: { createdAt: true, enrollmentIds: true, path: true },
    where: {
      classSubjectId,
      createdAt: { gt: since },
      enrollmentIds: { ne: [] },
      kind: "practice",
    },
  });

  const practice = given.map((row) => ({ ...row, place: readPathPlace(row) }));

  // A path is for one skill, and each student has their own.
  return ({ answeredAt, personIds, skillId }) =>
    personIds.every((id) =>
      practice.some(
        ({ createdAt, enrollmentIds, place }) =>
          createdAt > answeredAt &&
          enrollmentIds.includes(enrollmentOf.get(id) ?? "") &&
          (place === null || place.goalSkillId === skillId),
      ),
    );
}

/** Who in a class needs a hand, with what, and who needs it with the same thing. */
export const seeClassLearning = defineSchoolRead({
  area: "learning",
  complete: async ({ groups, needs, skills }) => {
    const ids = skills.map(({ id }) => id);

    const [practiced, rows, pictures] = await Promise.all([
      Promise.all(groups.map((group) => findPractice(group))),
      getSkillNameRows(ids),
      pictureSkills(toIdKey(ids)),
    ]);

    const names = new Map(rows.map(({ id, name }) => [id, name]));

    return {
      groups: practiced,
      needs,
      skills: ids.map((id) => ({
        id,
        name: names.get(id) ?? "",
        picture: pictures.get(id) ?? null,
      })),
    };
  },
  input: z.strictObject({ classSubjectId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassLearning",
  needsLessons: true,
  output: learningSchema,
  run: async ({ db, now, school, target, teaches }, { classSubjectId }) => {
    const sinceDays = (days: number) => new Date(now.getTime() - days * MS_PER_DAY);

    const classId = target.classId ?? "";
    const { ageOf, enrollments } = await readClassToGive({ classId, db, now, school });

    const work = await db.query.assignments.findMany({
      columns: { id: true },
      limit: UNIT_WORK,
      orderBy: { createdAt: "desc" },
      // The unit is the class's. One student's path may be about anything they missed this year.
      where: { ...NOT_ON_A_PATH, classId, classSubjectId, createdAt: { gt: sinceDays(UNIT_DAYS) } },
    });

    const assignmentIds = work.map(({ id }) => id);

    // What somebody got right on their own path since takes them out of a group too.
    const onPaths = await db.query.assignments.findMany({
      columns: { id: true },
      where: { ...ON_A_PATH, classSubjectId, createdAt: { gt: sinceDays(UNIT_DAYS) } },
    });

    const skillIds = await listUnitSkills({ assignmentIds, db });
    const personIds = enrollments.map(({ personId }) => personId);

    if (skillIds.length === 0 || personIds.length === 0) {
      return { groups: [], needs: {}, skills: [] };
    }

    const levels = await readLevelsInSubjects({
      classSubjectIds: [classSubjectId],
      db,
      now,
      personIds,
      school,
      skillIds,
      teaches,
    });

    const needs = levels.filter(({ level }) => level === "needsHand");

    const latest = await listLatestAnswers({
      assignmentIds: [...assignmentIds, ...onPaths.map(({ id }) => id)],
      db,
      now,
      personIds,
      school,
      since: sinceDays(STUCK_DAYS),
      skillIds,
      teaches,
    });

    const isHelped = await readHelped({
      classSubjectId,
      db,
      enrollmentOf: new Map(enrollments.map(({ id, personId }) => [personId, id])),
      since: sinceDays(UNIT_DAYS),
    });

    const groups = findStuckGroups({ latest, needs, students: personIds.length }).filter(
      (one) => !isHelped(one),
    );

    const open = needs.filter(
      ({ answeredAt, personId, skillId }) =>
        !isHelped({ answeredAt, personIds: [personId], skillId }),
    );

    const choices = await Promise.all(
      groups.map(
        async ({ choice }): Promise<GivenChoice | null> =>
          choice && (await readGivenChoice({ choice, db })),
      ),
    );

    const students = enrollments.map(({ gradeKey, personId }) => ({
      age: ageOf(gradeKey),
      personId,
    }));

    return {
      groups: groups.map(({ personIds: stuck, skillId }, index) => ({
        age: getAgeToSuit({ personIds: stuck, students }),
        choice: choices[index] ?? null,
        hasPractice: false,
        personIds: stuck,
        skillId,
      })),
      needs: Object.fromEntries(
        [...Map.groupBy(open, ({ personId }) => personId)].map(([personId, own]) => [
          personId,
          own.map(({ skillId }) => skillId),
        ]),
      ),
      skills: skillIds.map((id) => ({ id, name: "", picture: null })),
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
