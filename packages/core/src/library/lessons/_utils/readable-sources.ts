import "server-only";
import { type TransactionClient, and } from "@zoonk/db";
import { getContentOwner } from "../../_utils/content-organization";

/** A lesson that read private material is only for whoever may read that material. */
export async function assertLessonSourcesReadable(
  tx: TransactionClient,
  { lessonId, sourceIds }: { lessonId: string; sourceIds: readonly string[] },
): Promise<void> {
  if (sourceIds.length === 0) {
    return;
  }

  const privateSources = await tx.orm.public.Source.where((row) =>
    and(row.id.in([...new Set(sourceIds)]), row.visibility.eq("private")),
  )
    .select("organizationId", "ownerId")
    .all();

  if (privateSources.length === 0) {
    return;
  }

  const lesson = await tx.orm.public.Lesson.where({ id: lessonId })
    .select("organizationId", "ownerId", "visibility")
    .firstOrThrow();

  const { organizationId, teamOnly } = getContentOwner(lesson);

  const isReadable = privateSources.every((source) =>
    source.ownerId
      ? source.ownerId === lesson.ownerId
      : teamOnly && source.organizationId === organizationId,
  );

  if (!isReadable) {
    throw new Error(`Lesson ${lessonId} read private material its readers can't.`);
  }
}
