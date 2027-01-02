import "server-only";
import { sql } from "@zoonk/db";
import { ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { findFollowed } from "../classes/find-followed";
import { nameCourses } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { followedSchema, toFollowed } from "../library/skill-codes";
import { readOwners } from "../people/person-ids";
import { localizedSchema } from "../places/place-schema";
import { SKILL_LEVELS } from "../skills/skill-level";
import { getTeachingLanguage } from "../teaching/teaching-days";
import { type ClassNeeds, type ClassStanding, listGoals, readClassNeeds } from "./read-class-needs";

/** More than a class has, so nobody's list is cut. */
const MOST_STUDENTS = 200;

export const pathAskedSchema = z.strictObject({
  classId: uuidSchema(),
  /** The subject the skill is wanted in, for one nobody of them was asked about yet. */
  classSubjectId: uuidSchema().optional(),
  /** Everybody in the class who needs a hand when it's left out. */
  personIds: z.array(uuidSchema()).max(MOST_STUDENTS).optional(),
  /** What the paths are for. Without it, what each of them needs first. */
  skillId: uuidSchema().optional(),
});
export type PathAsked = z.output<typeof pathAskedSchema>;

const needSchema = z.object({
  classSubjectId: z.string(),
  level: z.enum(SKILL_LEVELS).nullable(),
  personId: z.string(),
  skillId: z.string(),
});

const askedLessonSchema = z.object({ itemId: z.string(), stage: z.enum(ContentStage).nullable() });

const pathNeedsSchema = z.object({
  /** The bank's questions each of them already answered on what they need. */
  answered: z.array(z.object({ itemId: z.string(), personId: z.string() })),
  className: z.string(),
  /** What each would work on, one in each subject. */
  goals: z.array(needSchema),
  languages: z.array(z.string()),
  /** Everything they don't know yet, the first to work on first. */
  needs: z.array(needSchema),
  schoolId: z.string(),
  students: z.array(
    z.object({
      age: z.int().nullable(),
      enrollmentId: z.string(),
      gradeKey: z.string(),
      name: shownNameSchema,
      personId: z.string(),
    }),
  ),
  subjects: z.array(
    z.object({
      /** Official items whose lessons somebody at this school asked for, and the readers each is for. */
      asked: z.array(askedLessonSchema),
      /** By grade, what it follows. */
      followed: z.record(z.string(), followedSchema),
      /** Lessons somebody in this class was given. */
      givenLessonIds: z.array(z.string()),
      id: z.string(),
      key: z.string(),
      name: localizedSchema,
      /** Private lessons of this school that its class may have. */
      ownLessonIds: z.array(z.string()),
    }),
  ),
  /** What its lessons are written in. */
  teachingLanguage: z.string(),
});
export type PathNeeds = z.output<typeof pathNeedsSchema>;

async function listAnswered({
  db,
  personIds,
  skillIds,
}: {
  db: SchoolsDb;
  personIds: readonly string[];
  skillIds: readonly string[];
}) {
  if (personIds.length === 0 || skillIds.length === 0) {
    return [];
  }

  const { ids, toOwner } = await readOwners(db, personIds);

  const { rows } = await db.execute<{ itemId: string; personId: string }>(sql`
    SELECT DISTINCT person_id AS "personId", item_id AS "itemId" FROM work_answers
    WHERE person_id = ANY(${sql.param(ids)}::uuid[])
      AND skill_id = ANY(${sql.param([...skillIds])}::uuid[]) AND item_id IS NOT NULL`);

  return rows.map((row) => toOwner(row));
}

/** What a skill somebody picked is for each of these students, in the subject that asked them about it last. */
function pickAsked({
  asked: { classSubjectId, personIds, skillId },
  needs,
}: {
  asked: Omit<PathAsked, "classId"> & { skillId: string };
  needs: ClassNeeds;
}): z.output<typeof needSchema>[] {
  // For a whole class it's only for who needs it, and somebody picked by name is the teacher's to judge.
  if (!personIds) {
    return listGoals({ isFor: (one) => one.skillId === skillId, needs });
  }

  const mayGive = new Set(needs.subjects.flatMap((one) => (one.mayGive ? [one.id] : [])));

  return needs.students.flatMap(({ personId }) => {
    const own = needs.standings.find((one) => one.personId === personId && one.skillId === skillId);

    const inSubject = own?.classSubjectId ?? classSubjectId;

    return inSubject && mayGive.has(inSubject)
      ? [{ classSubjectId: inSubject, level: own?.level ?? null, personId, skillId }]
      : [];
  });
}

function findGoals({ asked, needs }: { asked: Omit<PathAsked, "classId">; needs: ClassNeeds }) {
  const { personIds, skillId } = asked;

  if (skillId) {
    return pickAsked({ asked: { ...asked, skillId }, needs });
  }

  // Without naming anybody, it's for who needs a hand. Somebody who's getting there has one when they're picked.
  const isFor = ({ level }: ClassStanding) => personIds !== undefined || level === "needsHand";
  return listGoals({ isFor, needs });
}

/** What the paths some students could be given are made from. Everything that's the library's is found after it. */
export const seePathNeeds = defineSchoolRead({
  area: "work",
  complete: async (seen) => seen && { ...seen, subjects: await nameCourses(seen.subjects) },
  forChangers: true,
  input: pathAskedSchema,
  name: "seePathNeeds",
  needsLessons: true,
  output: pathNeedsSchema.nullable(),
  run: async (given, { classId, ...asked }) => {
    const { actor, db, may, now, school, teaches } = given;

    if (!may("see", "learning")) {
      return null;
    }

    const { personIds } = asked;
    const needs = await readClassNeeds({ actor, classId, db, now, personIds, school, teaches });
    const { isYearOpen, rules, schoolClass, standings, students } = needs;

    if (!isYearOpen) {
      return null;
    }

    const goals = findGoals({ asked, needs });

    const subjects = needs.subjects.filter(({ id }) =>
      goals.some(({ classSubjectId }) => classSubjectId === id),
    );

    const places = await db.query.enrollments.findMany({
      columns: { gradeKey: true, id: true },
      where: { id: { in: students.map(({ enrollmentId }) => enrollmentId) } },
    });

    const grades = rules.stages.flatMap((stage) => stage.grades);
    const gradeOf = new Map(places.map(({ gradeKey, id }) => [id, gradeKey]));

    const lessonsGiven = await db.query.assignments.findMany({
      columns: { classSubjectId: true, lessonId: true },
      where: {
        classSubjectId: { in: subjects.map(({ id }) => id) },
        lessonId: { isNotNull: true },
      },
    });

    const ownLessons = await db.query.ownLessons.findMany({
      columns: {
        id: true,
        isShared: true,
        itemId: true,
        lessonId: true,
        stage: true,
        subjectKey: true,
      },
      where: {
        gradeKey: { in: schoolClass.gradeKeys },
        subjectKey: { in: subjects.map(({ subjectKey }) => subjectKey) },
      },
    });

    return {
      answered: await listAnswered({
        db,
        personIds: goals.map(({ personId }) => personId),
        skillIds: [...goals, ...standings].map(({ skillId }) => skillId),
      }),
      className: schoolClass.name,
      goals,
      languages: rules.languages,
      needs: standings,
      schoolId: school.id,
      students: students
        .filter(({ personId }) => goals.some((goal) => goal.personId === personId))
        .map((student) => {
          const gradeKey = gradeOf.get(student.enrollmentId) ?? "";
          const age = grades.find(({ key }) => key === gradeKey)?.age ?? null;
          return { ...student, age, gradeKey };
        }),
      subjects: subjects.map((subject) => {
        const { id, subjectKey: key } = subject;
        const own = ownLessons.filter(({ subjectKey }) => subjectKey === key);

        return {
          asked: own.flatMap(({ isShared, itemId, lessonId, stage }) =>
            isShared && !lessonId && itemId ? [{ itemId, stage }] : [],
          ),
          followed: Object.fromEntries(
            schoolClass.gradeKeys.map((gradeKey) => [
              gradeKey,
              toFollowed({
                curriculum: findFollowed({ gradeKey, rules, subject }),
                gradeKey,
                rules,
              }),
            ]),
          ),
          givenLessonIds: lessonsGiven.flatMap(({ classSubjectId, lessonId }) =>
            classSubjectId === id && lessonId ? [lessonId] : [],
          ),
          id,
          key,
          name: rules.subjects.find((one) => one.key === key)?.name ?? { en: key },
          ownLessonIds: own.flatMap((lesson) => (lesson.isShared ? [] : [lesson.id])),
        };
      }),
      teachingLanguage: getTeachingLanguage(rules.languages),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});
