import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getLessonRegenerationWhere } from "@zoonk/core/library/lessons/regeneration-filter";
import { db, matching, tables } from "@zoonk/db";

async function cachedCountLessonsForRegeneration(model?: string, promptVersion?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return db.$count(
    tables.lessons,
    matching.lessons(getLessonRegenerationWhere({ model, promptVersion })),
  );
}

export async function countLessonsForRegeneration({
  model,
  promptVersion,
}: {
  model?: string;
  promptVersion?: string;
}) {
  return cachedCountLessonsForRegeneration(model, promptVersion);
}
