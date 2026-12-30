import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { type LessonDraft, lessonDraftSchema } from "../draft-contract";

/** A draft by its own id, or by the lesson it changes. */
export async function findDraft(
  { id, organizationId }: { id: string; organizationId: string },
  client: TransactionClient = db,
): Promise<{
  draft: LessonDraft;
  id: string;
  lessonId: string | null;
  live: LessonDraft | null;
  updatedAt: Date;
} | null> {
  const row = await client.query.brandLessonDrafts.findFirst({
    where: { OR: [{ id }, { lessonId: id }], organizationId },
  });

  return row
    ? {
        draft: lessonDraftSchema.parse(row.draft),
        id: row.id,
        lessonId: row.lessonId,
        live: row.live === null ? null : lessonDraftSchema.parse(row.live),
        updatedAt: row.updatedAt,
      }
    : null;
}

export type SavedDraft = NonNullable<Awaited<ReturnType<typeof findDraft>>>;
