import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getLessonRegenerationWhere } from "@zoonk/core/library/lessons/regeneration-filter";
import { countRows, prisma } from "@zoonk/db";

const cachedCountLessonsForRegeneration = cacheAdminData((model?: string, promptVersion?: string) =>
  countRows(prisma.orm.public.Lesson.where(getLessonRegenerationWhere({ model, promptVersion }))),
);

export async function countLessonsForRegeneration({
  model,
  promptVersion,
}: {
  model?: string;
  promptVersion?: string;
}) {
  return cachedCountLessonsForRegeneration(model, promptVersion);
}
