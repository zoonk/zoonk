import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { type PublicFirstScreen, toPublicFirstScreen } from "./_utils/public-first-screen";
import { readLessonMap } from "./lesson-map";
import { CURRENT_STEPS } from "./lesson-versions";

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
  const isWritten = lesson.contentStatus === "completed" && firstStep !== undefined;

  const firstScreen: PublicFirstScreen | null = isWritten
    ? toPublicFirstScreen({ ...firstStep, language: lesson.language })
    : null;

  return {
    description: lesson.description,
    firstScreen,
    id: lesson.id,
    identityKey: lesson.identityKey,
    language: lesson.language,
    slug: lesson.slug,
    summary: readLessonMap(lesson.summary),
    title: lesson.title,
    updatedAt: lesson.updatedAt,
  };
}

export type PublicLibraryLesson = ReturnType<typeof toPublicLesson>;

/** By id, in one query: a page that shows several lessons reads them together. */
export async function getPublicLibraryLessons(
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

export async function getPublicLibraryLesson({
  lessonId,
}: {
  lessonId: string;
}): Promise<PublicLibraryLesson | null> {
  const [lesson] = (await getPublicLibraryLessons([lessonId])).values();
  return lesson ?? null;
}
