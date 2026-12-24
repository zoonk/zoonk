import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { prisma } from "@zoonk/db";

export async function countLibraryContent() {
  "use cache: private";
  await requireAdminRouteAccess();

  const [
    courses,
    chapters,
    lessons,
    lessonOutlines,
    steps,
    skills,
    items,
    images,
    audio,
    sources,
    examBlueprints,
  ] = await Promise.all([
    prisma.course.count({ where: { courseChapters: { some: {} } } }),
    prisma.chapter.count({ where: { outlineStatus: "completed" } }),
    prisma.lesson.count({ where: { contentStatus: "completed" } }),
    prisma.lesson.count(),
    prisma.step.count({ where: CURRENT_STEPS }),
    prisma.skill.count({ where: { mergedIntoId: null } }),
    prisma.item.count(),
    prisma.mediaAsset.count({ where: { kind: "image" } }),
    prisma.mediaAsset.count({ where: { kind: "audio" } }),
    prisma.source.count(),
    prisma.examBlueprint.count(),
  ]);

  return {
    audio,
    chapters,
    courses,
    examBlueprints,
    images,
    items,
    lessonOutlines,
    lessons,
    skills,
    sources,
    steps,
  };
}
