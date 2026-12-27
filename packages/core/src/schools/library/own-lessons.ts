import "server-only";
import { eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getOwnLessonState, loadOwnLesson } from "../content/own-lesson-work";
import { oweSchoolWork } from "../due/school-due";
import { readPlannedClass } from "../teaching/plan-place";

const MOST_SHOWN = 30;
export const MOST_TOPICS = 5;

/** Zoonk's lessons are for everyone. One somebody keeps to themselves is only for the school that made it. */
export async function mayUseLesson({
  db,
  isShared,
  lessonId,
}: {
  db: SchoolsDb;
  isShared: boolean;
  lessonId: string;
}): Promise<boolean> {
  return isShared || (await db.$count(tables.ownLessons, eq(tables.ownLessons.id, lessonId))) > 0;
}

/** The newest first. */
export async function listOwnLessonIds({
  db,
  gradeKeys,
  subjectKey,
}: {
  db: SchoolsDb;
  gradeKeys: string[];
  subjectKey: string;
}): Promise<string[]> {
  const rows = await db.query.ownLessons.findMany({
    columns: { id: true },
    limit: MOST_SHOWN,
    orderBy: { createdAt: "desc" },
    where: { gradeKey: { in: gradeKeys }, subjectKey },
  });

  return rows.map(({ id }) => id);
}

const ownLessonSchema = z.object({
  askedAt: z.date(),
  gradeKey: z.string(),
  id: z.string(),
  itemId: z.string().nullable(),
  subjectKey: z.string(),
  title: z.string(),
});

/** The lessons one school's teachers brought themselves, the newest first. */
export const listOwnLessons = defineSchoolList({
  area: "teaching",
  from: ({ schoolId }) => ({ school: schoolId }),
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listOwnLessons",
  needsLessons: true,
  output: z.object({ lessons: z.array(ownLessonSchema) }),
  run: async ({ reach }) => ({
    lessons: await reach.ownLessons.findMany({ limit: MOST_SHOWN, orderBy: { createdAt: "desc" } }),
  }),
});

/** Puts lessons a teacher asked for from their own file in their school's library, to be written. */
export const keepOwnLessons = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({
    classSubjectId: uuidSchema(),
    gradeKey: z.string(),
    lessons: z
      .array(
        z.strictObject({ id: uuidSchema(), itemId: uuidSchema().nullable(), title: z.string() }),
      )
      .min(1)
      .max(MOST_TOPICS),
    /** They said the file is theirs to use. */
    mayUse: z.literal(true),
  }),
  name: "keepOwnLessons",
  needsLessons: true,
  output: z.object({ added: z.int() }),
  run: async ({ actor, db, now }, { classSubjectId, gradeKey, lessons }) => {
    const { gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });

    if (!gradeKeys.includes(gradeKey)) {
      return refuse("notThere");
    }

    // The same file asked for again keeps what's there.
    const added = await db
      .insert(tables.ownLessons)
      .values(
        lessons.map((lesson) => ({
          ...lesson,
          gradeKey,
          madeById: actor.personId,
          subjectKey: subject.subjectKey,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: tables.ownLessons.id });

    // One transaction has one connection.
    for (const { id } of added) {
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await oweSchoolWork(db, { dueAt: now, kind: "writeOwnLesson", rowId: id });
    }

    return {
      after: { titles: lessons.map(({ title }) => title) },
      before: null,
      output: { added: added.length },
    };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});

/** Asks once more for a lesson that failed for good. Its plan's limits hold as they did the first time. */
export const askOwnLessonAgain = defineSchoolChange({
  area: "teaching",
  input: z.strictObject({ classSubjectId: uuidSchema(), lessonId: uuidSchema() }),
  load: ({ lessonId }) => loadOwnLesson(lessonId),
  name: "askOwnLessonAgain",
  needsLessons: true,
  output: z.object({}),
  run: async ({ db, loaded, now }, { classSubjectId, lessonId }) => {
    const { gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });

    const lesson = await db.query.ownLessons.findFirst({
      where: { gradeKey: { in: gradeKeys }, id: lessonId, subjectKey: subject.subjectKey },
    });

    if (!lesson || getOwnLessonState({ ...lesson, loaded }) !== "stopped") {
      return refuse("notThere");
    }

    foundRow(
      await db
        .update(tables.ownLessons)
        .set({ askedAt: now })
        .where(eq(tables.ownLessons.id, lessonId))
        .returning({ id: tables.ownLessons.id }),
    );

    await oweSchoolWork(db, { dueAt: now, kind: "writeOwnLesson", rowId: lessonId });
    return { after: { titles: [lesson.title] }, before: null, output: {} };
  },
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
