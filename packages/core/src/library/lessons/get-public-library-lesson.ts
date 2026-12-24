import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { type PublicFirstScreen, toPublicFirstScreen } from "./_utils/public-first-screen";
import { readLessonMap } from "./lesson-map";
import { CURRENT_STEPS } from "./lesson-versions";

async function getCachedPublicLesson(lessonId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryLessonCacheTag(lessonId));

  return db.query.lessons
    .findFirst({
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
      where: { id: lessonId },
      with: {
        steps: {
          columns: { content: true, kind: true },
          limit: 1,
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
        },
      },
    })
    .then((row) => row ?? null);
}

export async function getPublicLibraryLesson({ lessonId }: { lessonId: string }) {
  if (!isUuid(lessonId)) {
    return null;
  }

  const lesson = await getCachedPublicLesson(lessonId);

  if (!lesson || lesson.visibility !== "public" || isSecondTakeIdentityKey(lesson.identityKey)) {
    return null;
  }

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

export type PublicLibraryLesson = NonNullable<Awaited<ReturnType<typeof getPublicLibraryLesson>>>;
