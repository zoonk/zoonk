import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { isSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { type PublicFirstScreen, toPublicFirstScreen } from "./_utils/public-first-screen";
import { readLessonMap } from "./lesson-map";
import { getDefaultLessonMinutes } from "./lesson-minutes";
import { CURRENT_STEPS } from "./lesson-versions";

async function getCachedPublicLesson(lessonId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryLessonCacheTag(lessonId));

  return prisma.lesson.findUnique({
    select: {
      contentStatus: true,
      description: true,
      estimatedMinutes: true,
      id: true,
      identityKey: true,
      language: true,
      slug: true,
      steps: {
        orderBy: { position: "asc" },
        select: { content: true, kind: true },
        take: 1,
        where: CURRENT_STEPS,
      },
      summary: true,
      targetLanguage: true,
      title: true,
      updatedAt: true,
      visibility: true,
    },
    where: { id: lessonId },
  });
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
  const firstScreen: PublicFirstScreen | null = isWritten ? toPublicFirstScreen(firstStep) : null;

  return {
    description: lesson.description,
    estimatedMinutes: getDefaultLessonMinutes(lesson),
    firstScreen,
    id: lesson.id,
    language: lesson.language,
    slug: lesson.slug,
    summary: readLessonMap(lesson.summary),
    title: lesson.title,
    updatedAt: lesson.updatedAt,
  };
}

export type PublicLibraryLesson = NonNullable<Awaited<ReturnType<typeof getPublicLibraryLesson>>>;
