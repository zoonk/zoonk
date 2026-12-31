import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { inDefaultScript } from "../../language/reading-script/in-default-script";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { type PublicFirstScreen, toPublicFirstScreen } from "./_utils/public-first-screen";
import { readLessonMap } from "./lesson-map";
import { CURRENT_STEPS } from "./lesson-versions";
import { isLessonWritten } from "./written-lesson";

async function getCachedPublicLessons(lessonIds: string[]) {
  "use cache";
  cacheLife("catalog");
  cacheTag(...lessonIds.map((lessonId) => getLibraryLessonCacheTag(lessonId)));

  return db.query.lessons.findMany({
    columns: {
      contentStatus: true,
      description: true,
      id: true,
      identityKey: true,
      language: true,
      slug: true,
      summary: true,
      targetLanguage: true,
      title: true,
      updatedAt: true,
      visibility: true,
    },
    where: { id: { in: lessonIds } },
    with: {
      steps: {
        columns: { content: true, kind: true },
        limit: 1,
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
    },
  });
}

type CachedLesson = Awaited<ReturnType<typeof getCachedPublicLessons>>[number];

function toPublicLesson(lesson: CachedLesson) {
  const [firstStep] = lesson.steps;
  const isWritten = isLessonWritten(lesson);

  const firstScreen: PublicFirstScreen | null =
    isWritten && firstStep
      ? toPublicFirstScreen({ ...firstStep, language: lesson.language })
      : null;

  return {
    description: lesson.description,
    firstScreen,
    id: lesson.id,
    identityKey: lesson.identityKey,
    isWritten,
    language: lesson.language,
    slug: lesson.slug,
    summary: readLessonMap(lesson.summary),
    targetLanguage: lesson.targetLanguage,
    title: lesson.title,
    updatedAt: lesson.updatedAt,
  };
}

export type PublicLibraryLesson = ReturnType<typeof toPublicLesson>;

/** Internal: as stored, for a read that converts for its own reader. */
export async function getStoredPublicLessons(
  lessonIds: readonly string[],
): Promise<Map<string, PublicLibraryLesson>> {
  const ids = lessonIds.filter((lessonId) => isUuid(lessonId));
  const lessons = ids.length > 0 ? await getCachedPublicLessons(ids) : [];

  return new Map(
    lessons
      .filter(
        (lesson) => lesson.visibility === "public" && !isSecondTakeIdentityKey(lesson.identityKey),
      )
      .map((lesson) => [lesson.id, toPublicLesson(lesson)]),
  );
}

/** By id, in one query: a page that shows several lessons reads them together. */
export async function getPublicLibraryLessons(
  lessonIds: readonly string[],
): Promise<Map<string, PublicLibraryLesson>> {
  const lessons = await getStoredPublicLessons(lessonIds);

  return new Map(
    [...lessons].map(([id, lesson]) => [id, inDefaultScript(lesson, lesson.targetLanguage)]),
  );
}

export async function getPublicLibraryLesson({
  lessonId,
}: {
  lessonId: string;
}): Promise<PublicLibraryLesson | null> {
  const [lesson] = (await getPublicLibraryLessons([lessonId])).values();
  return lesson ?? null;
}
