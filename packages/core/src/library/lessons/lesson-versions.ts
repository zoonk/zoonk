import "server-only";
import { type Filter, type TransactionClient, db, eq, matching, max, sql, tables } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { lockItems } from "../items/lock-items";

/** What a lesson serves next; a screen a learner acts on is found by `stepsPlayableBy` instead. */
export const CURRENT_STEPS = {
  retiredAt: { isNull: true },
  staged: false,
} satisfies Filter<"steps">;

/**
 * Screens a learner may act on by id (answer, hint, ask about, report): any published version of a
 * lesson they can see. A replaced one counts, since `getPlayableLibraryLesson` keeps serving the
 * version they started until its screens are deleted.
 */
export function stepsPlayableBy(userId: string | null): Filter<"steps"> {
  return { lesson: libraryRowsVisibleTo(userId), staged: false };
}

/** A learner's opened version, replaced or not; null is the current one. */
export function stepsOfVersion(version: number | null): Filter<"steps"> {
  return version === null ? CURRENT_STEPS : { staged: false, version };
}

export const LESSON_PROGRESS_WINDOW_MS = MS_PER_WEEK;

/** A staged version replaces only an earlier staged one: the current version stays until it's published. */
export async function startLessonVersion(
  tx: TransactionClient,
  lessonId: string,
  { staged = false }: { staged?: boolean } = {},
): Promise<number> {
  const [latest] = await tx
    .select({ version: max(tables.steps.version) })
    .from(tables.steps)
    .where(eq(tables.steps.lessonId, lessonId));

  await tx
    .update(tables.steps)
    .set({ retiredAt: new Date() })
    .where(
      matching.steps({ lessonId, retiredAt: { isNull: true }, ...(staged ? { staged } : {}) }),
    );

  return (latest?.version ?? 0) + 1;
}

/** Marks and pictures fill a staged version while it waits, else the current one. */
export function toPreparedSteps<Step extends { staged: boolean }>(steps: readonly Step[]): Step[] {
  const staged = steps.some((step) => step.staged);
  return steps.filter((step) => step.staged === staged);
}

export function toPreparedVersion<Step extends { staged: boolean }, Summary>({
  stagedSummary,
  steps,
  summary,
}: {
  stagedSummary: Summary;
  steps: readonly Step[];
  summary: Summary;
}): { staged: boolean; steps: Step[]; summary: Summary } {
  const staged = steps.some((step) => step.staged);
  return { staged, steps: toPreparedSteps(steps), summary: staged ? stagedSummary : summary };
}

export async function readStagedLessonVersion(
  lessonId: string,
  client: TransactionClient = db,
): Promise<{ savedAt: number; version: number } | null> {
  const staged = await client.query.steps.findFirst({
    columns: { createdAt: true, version: true },
    where: { lessonId, retiredAt: { isNull: true }, staged: true },
  });

  return staged ? { savedAt: staged.createdAt.getTime(), version: staged.version } : null;
}

export async function lockCurrentLessonVersion(
  tx: TransactionClient,
  lessonId: string,
): Promise<number | null> {
  await tx.execute(
    sql`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR NO KEY UPDATE`,
  );

  const current = await tx.query.steps.findFirst({
    columns: { version: true },
    where: { lesson: { contentStatus: "completed" }, lessonId, ...CURRENT_STEPS },
  });

  return current?.version ?? null;
}

export async function readCurrentLessonVersion(lessonId: string): Promise<number | null> {
  const current = await db.query.steps.findFirst({
    columns: { version: true },
    where: { lessonId, ...CURRENT_STEPS },
  });

  return current?.version ?? null;
}

/**
 * A replaced question may have been wrong, so it leaves the practice bank once no current screen
 * of a lesson still taught asks it.
 */
export async function retireUnaskedQuestions(
  tx: TransactionClient,
  askedBy: Filter<"steps"> | { itemIds: string[] },
): Promise<void> {
  const unasked = await tx.query.items.findMany({
    columns: { id: true },
    where: {
      ...("itemIds" in askedBy ? { id: { in: [...askedBy.itemIds] } } : { steps: askedBy }),
      NOT: { steps: { ...CURRENT_STEPS, lesson: { setAsideAt: { isNull: true } } } },
      retiredAt: { isNull: true },
    },
  });

  if (unasked.length === 0) {
    return;
  }

  const ids = unasked.map(({ id }) => id);

  await lockItems(tx, ids);

  await tx
    .update(tables.items)
    .set({ retiredAt: new Date() })
    .where(matching.items({ id: { in: [...ids] } }));
}

/** A pinned version stays until its pin ends, however long ago it was replaced. */
export async function deleteRetiredSteps({
  now = new Date(),
}: { now?: Date } = {}): Promise<number> {
  const before = new Date(now.getTime() - LESSON_PROGRESS_WINDOW_MS);

  await db.transaction((tx) => retireUnaskedQuestions(tx, { retiredAt: { lt: before } }));
  await db.delete(tables.lessonPins).where(matching.lessonPins({ until: { lt: now } }));

  const { rows: deleted } = await db.execute<{ lessonId: string }>(sql`
    DELETE FROM library_steps step
    WHERE step.retired_at < ${before}::timestamp AND NOT EXISTS (
      SELECT 1 FROM lesson_pins pin
      WHERE pin.lesson_id = step.lesson_id AND pin.version = step.version
    )
    RETURNING step.lesson_id AS "lessonId"`);

  await deleteUnusedDrawings([...new Set(deleted.map(({ lessonId }) => lessonId))]);

  return deleted.length;
}

/**
 * A drawing no screen names any more was a replaced version's. One a fix names stays: it waits for
 * its approval, or an undo puts it back.
 */
async function deleteUnusedDrawings(lessonIds: readonly string[]): Promise<void> {
  if (lessonIds.length > 0) {
    await db.execute(sql`
      DELETE FROM lesson_drawings d
      WHERE d.lesson_id = ANY(${sql.param(lessonIds)}::uuid[])
        AND NOT EXISTS (
          SELECT 1 FROM library_steps s
          WHERE s.lesson_id = d.lesson_id AND s.content::text LIKE '%' || d.id::text || '%'
        )
        AND NOT EXISTS (
          SELECT 1 FROM content_fixes f
          WHERE f.unit = 'lesson' AND f.unit_id = d.lesson_id
            AND f.status IN ('proposed', 'approved', 'applied')
            AND f.changes::text LIKE '%' || d.id::text || '%'
        )
    `);
  }
}
