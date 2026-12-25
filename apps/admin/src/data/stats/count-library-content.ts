import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { db, eq, matching, tables } from "@zoonk/db";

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
    db.$count(tables.courses, matching.courses({ courseChapters: true })),
    db.$count(tables.chapters, eq(tables.chapters.outlineStatus, "completed")),
    db.$count(tables.lessons, eq(tables.lessons.contentStatus, "completed")),
    db.$count(tables.lessons),
    db.$count(tables.steps, matching.steps(CURRENT_STEPS)),
    db.$count(tables.skills, matching.skills({ mergedIntoId: { isNull: true } })),
    db.$count(tables.items),
    db.$count(tables.mediaAssets, eq(tables.mediaAssets.kind, "image")),
    db.$count(tables.mediaAssets, eq(tables.mediaAssets.kind, "audio")),
    db.$count(tables.sources),
    db.$count(tables.examBlueprints),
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
