import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { countRows, prisma } from "@zoonk/db";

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
    countRows(prisma.orm.public.Course.where((row) => row.courseChapters.some())),
    countRows(prisma.orm.public.Chapter.where({ outlineStatus: "completed" })),
    countRows(prisma.orm.public.Lesson.where({ contentStatus: "completed" })),
    countRows(prisma.orm.public.Lesson),
    countRows(prisma.orm.public.Step.where(CURRENT_STEPS)),
    countRows(prisma.orm.public.Skill.where({ mergedIntoId: null })),
    countRows(prisma.orm.public.Item),
    countRows(prisma.orm.public.MediaAsset.where({ kind: "image" })),
    countRows(prisma.orm.public.MediaAsset.where({ kind: "audio" })),
    countRows(prisma.orm.public.Source),
    countRows(prisma.orm.public.ExamBlueprint),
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
