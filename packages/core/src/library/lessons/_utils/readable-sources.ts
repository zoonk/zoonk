import "server-only";
import { type TransactionClient, foundRow } from "@zoonk/db";
import { getContentOwner } from "../../_utils/content-organization";

/** A lesson that read private material is only for whoever may read that material. */
export async function assertLessonSourcesReadable(
  tx: TransactionClient,
  { lessonId, sourceIds }: { lessonId: string; sourceIds: readonly string[] },
): Promise<void> {
  if (sourceIds.length === 0) {
    return;
  }

  const privateSources = await tx.query.sources.findMany({
    columns: { organizationId: true, ownerId: true },
    where: { id: { in: [...new Set(sourceIds)] }, visibility: "private" },
  });

  if (privateSources.length === 0) {
    return;
  }

  const lesson = foundRow(
    await tx.query.lessons.findFirst({
      columns: { organizationId: true, ownerId: true, visibility: true },
      where: { id: lessonId },
    }),
  );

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
