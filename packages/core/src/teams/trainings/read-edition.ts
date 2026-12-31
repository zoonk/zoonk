import "server-only";
import { type TeamsEdition, type TransactionClient } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getLessonGenerationStates } from "../../library/generation/lesson-generation-state";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { type SaidLesson, readLanguageGap } from "../languages/language-pair";
import { readLessonPictures } from "../pictures/lesson-pictures";
import { findStuck } from "../writing/find-stuck";
import { listWaitingLessons } from "../writing/waiting-lessons";
import { type Brief, TEST_WORK, isGoing, isNamedOnly } from "./brief";
import {
  type TeachableCourse,
  findTeachableCourse,
  listFirstLessons,
} from "./find-teachable-course";
import { namingSchema, toNaming, toWriting, writingSchema } from "./training-parts";

const lessonSchema = z.object({
  chapterId: uuidSchema(),
  /** Of another language, its new version when one waits for a yes. */
  id: uuidSchema(),
  isRead: z.boolean(),
  /** It may not say what the first language says. */
  isUnsure: z.boolean(),
  minutes: z.int(),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  writing: writingSchema,
});

export const editionSchema = z.object({
  chapters: z.array(z.object({ id: uuidSchema(), title: z.string() })),
  courseId: uuidSchema(),
  id: uuidSchema(),
  isBehind: z.boolean(),
  /** One of Zoonk's: its first lessons are written when it's given, and the others as people get to them. */
  isCatalog: z.boolean(),
  isGoing: z.boolean(),
  isReady: z.boolean(),
  /** Every lesson of it is there, and its test. */
  isWhole: z.boolean(),
  language: z.string(),
  lessons: z.array(lessonSchema),
  naming: namingSchema,
  /** How many lessons bringing it up to date writes. */
  toWrite: z.int(),
  /** The rules of the first language that got lost on the way. */
  untold: z.array(z.string()),
  waiting: z.int(),
  /** Of those, the new versions that aren't written. */
  waitingToWrite: z.int(),
});

/** Somebody says yes to what people get next, so that's what they open. */
function toShown({
  id: lessonId,
  read,
  said,
}: {
  id: string;
  read: ReadonlySet<string>;
  said: SaidLesson | undefined;
}) {
  const id = said?.version?.isWritten ? said.version.id : lessonId;
  return { id, isRead: read.has(id), isUnsure: said?.isUnsure ?? false };
}

/** Of one of Zoonk's courses, the ones it doesn't open with. */
function listLater(course: TeachableCourse | null): Set<string> {
  const first = new Set(course ? listFirstLessons(course).map(({ id }) => id) : []);

  return new Set(
    course?.isCatalog ? course.lessons.flatMap(({ id }) => (first.has(id) ? [] : [id])) : [],
  );
}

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
    db.query.courses.findFirst({ columns: { outlineStatus: true }, where: { id: courseId } }),
  ]);

  const lessons = course?.lessons ?? [];
  const lessonIds = lessons.map(({ id }) => id);

  const [waiting, states, gap] = await Promise.all([
    listWaitingLessons(db, { lessonIds, organizationId }),
    getLessonGenerationStates(lessonIds, db),
    behindSince
      ? readLanguageGap(db, { courseId, organizationId, trainingId })
      : { isBehind: false, isWhole: true, lessons: [], toWrite: 0 },
  ]);

  const said = new Map(gap.lessons.map((lesson) => [lesson.id, lesson]));

  const read = new Set(readLessonIds);
  const isOwn = course?.isOwn ?? true;

  // What's only named waits for somebody's press, so it didn't fail.
  const isWorkedOn = (...works: string[]) =>
    isOwn ? isNamedOnly(brief) || works.some((work) => isGoing(brief, work)) : null;

  // Another language's test is written on its own, or with the rest of that language.
  const testWorks = isMain ? [TEST_WORK] : [TEST_WORK, courseId];
  const later = listLater(course);

  const stuck = await findStuck(db, { lessonIds: [...later], organizationId });

  const pictureOf = await readLessonPictures([
    ...lessonIds,
    ...gap.lessons.flatMap(({ version }) => version?.id ?? []),
  ]);

  const toShownWriting = (id: string, writing: ReturnType<typeof toWriting>) =>
    later.has(id) && !stuck.has(id) ? ("asTheyGo" as const) : writing;

  return {
    chapters: course?.chapters ?? [],
    isBehind: gap.isBehind,
    isCatalog: course?.isCatalog ?? false,
    isGoing: isGoing(brief, courseId),
    isOwn,
    isWhole: gap.isWhole && lessons.every(({ id, isWritten }) => isWritten || later.has(id)),
    lessons: lessons.map(({ chapterId, id, isByHand, isTest, isWritten, minutes, title }) => ({
      chapterId,
      ...toShown({ id, read, said: said.get(id) }),
      minutes,
      picture: pictureOf(id),
      title,
      writing: toShownWriting(
        id,
        toWriting({
          isByHand,
          isGoing: isTest ? isWorkedOn(...testWorks) : isWorkedOn(courseId),
          isWritten,
          state: states.get(id)?.status,
        }),
      ),
    })),
    lost: gap.lessons.flatMap(({ lost }) => lost),
    naming: toNaming({
      isGoing: isOwn ? isGoing(brief, courseId) : null,
      status: row?.outlineStatus,
    }),
    toWrite: gap.toWrite,
    waiting: waiting.length,
    waitingToWrite: waiting.filter(({ isWritten }) => !isWritten).length,
  };
}
