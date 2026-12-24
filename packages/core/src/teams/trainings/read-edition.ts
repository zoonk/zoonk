import "server-only";
import { type TeamsEdition, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { readLanguageGap } from "../languages/language-pair";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { type Brief, TEST_WORK, isGoing } from "./brief";
import { findTeachableCourse } from "./find-teachable-course";
import { namingSchema, toNaming, toWriting, writingSchema } from "./training-parts";

const lessonSchema = z.object({
  id: uuidSchema(),
  isRead: z.boolean(),
  minutes: z.int(),
  title: z.string(),
  writing: writingSchema,
});

export const editionSchema = z.object({
  courseId: uuidSchema(),
  id: uuidSchema(),
  isBehind: z.boolean(),
  isGoing: z.boolean(),
  isReady: z.boolean(),
  language: z.string(),
  lessons: z.array(lessonSchema),
  naming: namingSchema,
  /** How many lessons bringing it up to date writes. */
  toWrite: z.int(),
  untold: z.array(z.string()),
  waiting: z.int(),
  /** Of those, the new versions that aren't written. */
  waitingToWrite: z.int(),
});

/** One language of a course, for whoever writes it. */
export async function readEdition(
  db: TransactionClient,
  {
    behindSince,
    brief,
    chapterIds,
    courseId,
    isMain,
    organizationId,
    readLessonIds,
    trainingId,
  }: Pick<
    TeamsEdition,
    "behindSince" | "chapterIds" | "courseId" | "organizationId" | "readLessonIds" | "trainingId"
  > & { brief: Brief; isMain: boolean },
) {
  const [course, row] = await Promise.all([
    findTeachableCourse(db, { chapterIds, courseId, organizationId }),
    db.course.findUnique({ select: { outlineStatus: true }, where: { id: courseId } }),
  ]);

  const lessons = course?.lessons ?? [];

  const waiting = await listWaitingLessons(db, {
    lessonIds: lessons.map(({ id }) => id),
    organizationId,
  });

  const states = await getLessonGenerationStates(
    lessons.map(({ id }) => id),
    db,
  );

  const read = new Set(readLessonIds);
  const isOwn = course?.isOwn ?? true;

  const isWorkedOn = (...works: string[]) =>
    isOwn ? works.some((work) => isGoing(brief, work)) : null;

  // Another language's test is written on its own, or with the rest of that language.
  const testWorks = isMain ? [TEST_WORK] : [TEST_WORK, courseId];

  const gap = behindSince
    ? await readLanguageGap(db, { courseId, organizationId, trainingId })
    : { isBehind: false, toWrite: 0 };

  return {
    ...gap,
    isGoing: isGoing(brief, courseId),
    isOwn,
    lessons: lessons.map(({ id, isTest, isWritten, minutes, title }) => ({
      id,
      isRead: read.has(id),
      minutes,
      title,
      writing: toWriting({
        isGoing: isTest ? isWorkedOn(...testWorks) : isWorkedOn(courseId),
        isWritten,
        state: states.get(id)?.status,
      }),
    })),
    naming: toNaming({ isGoing: isWorkedOn(courseId), status: row?.outlineStatus }),
    waiting: waiting.length,
    waitingToWrite: waiting.filter(({ isWritten }) => !isWritten).length,
  };
}
