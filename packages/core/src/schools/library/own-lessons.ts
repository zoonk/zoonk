import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type OwnLesson, eq, foundRow, tables } from "@zoonk/db";
import { ContentStage } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolList, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { getOwnLessonState, loadOwnLesson } from "../content/own-lesson-work";
import { oweSchoolWork } from "../due/school-due";
import { startWritingLessons } from "../due/start-due-work";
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

/** The one lesson it stands for. Null for an official item's, which may be several. */
export function toLessonId({
  id,
  isShared,
  lessonId,
}: Pick<OwnLesson, "id" | "isShared" | "lessonId">): string | null {
  return isShared ? lessonId : id;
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
    columns: { id: true, isShared: true, lessonId: true },
    limit: MOST_SHOWN,
    orderBy: { createdAt: "desc" },
    where: { gradeKey: { in: gradeKeys }, subjectKey },
  });

  // An official item's are in the class's course.
  return rows.flatMap((row) => toLessonId(row) ?? []);
}

const ownLessonSchema = z.object({
  askedAt: z.date(),
  gradeKey: z.string(),
  id: z.string(),
  /** Everyone gets it, with nothing of the file in it. */
  isShared: z.boolean(),
  itemId: z.string().nullable(),
  language: z.string().nullable(),
  lessonId: z.string().nullable(),
  stage: z.enum(ContentStage).nullable(),
  subjectKey: z.string(),
  title: z.string(),
});

/** The lessons one school's teachers asked for from their files, the newest first. */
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

const title = z.string();

/** What a topic of a file becomes. Only our server says which, from what it sealed. */
const askedSchema = z.discriminatedUnion("kind", [
  /** A private lesson, whose rows are already there. */
  z.strictObject({
    id: uuidSchema(),
    itemId: uuidSchema().nullable(),
    kind: z.literal("own"),
    title,
  }),
  /** Everyone's lessons of an official item nobody wrote. */
  z.strictObject({
    itemId: uuidSchema(),
    kind: z.literal("item"),
    language: z.string(),
    stage: z.enum(ContentStage).nullable(),
    title,
  }),
  /** Everyone's lesson on a topic no item asks. */
  z.strictObject({
    itemId: uuidSchema().nullable(),
    kind: z.literal("topic"),
    lessonId: uuidSchema(),
    title,
  }),
]);

export type AskedOfFile = z.output<typeof askedSchema>;

/** What a teacher asked for already isn't asked again. A private lesson has one id for good. */
async function isAsked(
  db: SchoolsDb,
  { gradeKey, lesson, subjectKey }: { gradeKey: string; lesson: AskedOfFile; subjectKey: string },
): Promise<boolean> {
  if (lesson.kind === "own") {
    return false;
  }

  const same =
    lesson.kind === "topic"
      ? { lessonId: lesson.lessonId }
      : { itemId: lesson.itemId, lessonId: { isNull: true } as const };

  const found = await db.query.ownLessons.findFirst({
    columns: { id: true },
    where: { ...same, gradeKey, isShared: true, subjectKey },
  });

  return found !== undefined;
}

function toRow(lesson: AskedOfFile) {
  if (lesson.kind === "own") {
    const { id, itemId, title: name } = lesson;
    return { id, isShared: false, itemId, title: name };
  }

  const { kind: _kind, ...row } = lesson;
  return { ...row, id: randomUUIDv7(), isShared: true };
}

/** Adds what nobody at the school asked for yet, and owes its writing in the same transaction. Says how many. */
export async function keepAsked({
  db,
  gradeKey,
  lessons,
  madeById,
  now,
  subjectKey,
}: {
  db: SchoolsDb;
  gradeKey: string;
  lessons: readonly AskedOfFile[];
  madeById: string;
  now: Date;
  subjectKey: string;
}): Promise<number> {
  const isNew: AskedOfFile[] = [];

  // One transaction has one connection.
  for (const lesson of lessons) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    if (!(await isAsked(db, { gradeKey, lesson, subjectKey }))) {
      isNew.push(lesson);
    }
  }

  // The same file asked for again keeps what's there.
  const added =
    isNew.length > 0
      ? await db
          .insert(tables.ownLessons)
          .values(isNew.map((lesson) => ({ ...toRow(lesson), gradeKey, madeById, subjectKey })))
          .onConflictDoNothing()
          .returning({ id: tables.ownLessons.id })
      : [];

  for (const { id } of added) {
    // oxlint-disable-next-line no-await-in-loop -- See above.
    await oweSchoolWork(db, { dueAt: now, kind: "writeOwnLesson", rowId: id });
  }

  return added.length;
}

/** Puts what a teacher asked for from their own file in their school's library, to be written. */
export const keepOwnLessons = defineSchoolChange({
  area: "teaching",
  input: z
    .strictObject({
      classSubjectId: uuidSchema(),
      gradeKey: z.string(),
      lessons: z.array(askedSchema).min(1).max(MOST_TOPICS),
      /** They said the file is theirs to use. Only a private lesson uses anything of it. */
      mayUse: z.boolean(),
    })
    .refine(({ lessons, mayUse }) => mayUse || lessons.every(({ kind }) => kind !== "own")),
  name: "keepOwnLessons",
  needsLessons: true,
  output: z.object({ added: z.int() }),
  run: async ({ actor, db, now }, { classSubjectId, gradeKey, lessons }) => {
    const { gradeKeys, subject } = await readPlannedClass({ classSubjectId, db });
    const { subjectKey } = subject;

    if (!gradeKeys.includes(gradeKey)) {
      return refuse("notThere");
    }

    const added = await keepAsked({
      db,
      gradeKey,
      lessons,
      madeById: actor.personId,
      now,
      subjectKey,
    });

    return {
      after: { titles: lessons.map((lesson) => lesson.title) },
      before: null,
      output: { added },
    };
  },
  starts: () => startWritingLessons(),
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
      where: {
        gradeKey: { in: gradeKeys },
        id: lessonId,
        // Everyone's is our team's to look at.
        isShared: false,
        subjectKey: subject.subjectKey,
      },
    });

    if (!lesson || getOwnLessonState({ ...lesson, loaded }) !== "stopped") {
      return refuse("notThere");
    }

    foundRow(
      await db
        .update(tables.ownLessons)
        .set({ askedAt: now })
        .where(eq(tables.ownLessons.id, lesson.id))
        .returning({ id: tables.ownLessons.id }),
    );

    await oweSchoolWork(db, { dueAt: now, kind: "writeOwnLesson", rowId: lesson.id });
    return { after: { titles: [lesson.title] }, before: null, output: {} };
  },
  starts: () => startWritingLessons(),
  target: ({ classSubjectId }) => ({ classSubject: classSubjectId }),
});
