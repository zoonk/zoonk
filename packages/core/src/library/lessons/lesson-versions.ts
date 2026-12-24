import "server-only";
import { type Filter, type TransactionClient, and, prisma, queryRows, sql } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { lockItems } from "../items/lock-items";

/** What a lesson serves next; a screen a learner acts on is found by `stepsPlayableBy` instead. */
export const CURRENT_STEPS = { retiredAt: null, staged: false } as const;

/** `CURRENT_STEPS` as a condition, to combine with others inside `and` or a relation's `some`. */
export const isCurrentStep: Filter<"Step"> = (step) =>
  and(step.retiredAt.isNull(), step.staged.eq(false));

/**
 * Screens a learner may act on by id (answer, hint, ask about, report): any published version of a
 * lesson they can see. A replaced one counts, since `getPlayableLibraryLesson` keeps serving the
 * version they started until its screens are deleted.
 */
export function stepsPlayableBy(userId: string | null): Filter<"Step"> {
  return (row) => and(row.lesson.some(libraryRowsVisibleTo(userId)), row.staged.eq(false));
}

/** A learner's opened version, replaced or not; null is the current one. */
export function stepsOfVersion(version: number | null): Filter<"Step"> {
  return version === null
    ? isCurrentStep
    : (step) => and(step.staged.eq(false), step.version.eq(version));
}

export const LESSON_PROGRESS_WINDOW_MS = MS_PER_WEEK;

/** A staged version replaces only an earlier staged one: the current version stays until it's published. */
export async function startLessonVersion(
  tx: TransactionClient,
  lessonId: string,
  { staged = false }: { staged?: boolean } = {},
): Promise<number> {
  const latest = await tx.orm.public.Step.where({ lessonId }).aggregate((steps) => ({
    version: steps.max("version"),
  }));

  await tx.orm.public.Step.where({
    lessonId,
    retiredAt: null,
    ...(staged ? { staged } : {}),
  }).updateAndCount({ retiredAt: new Date() });

  return (latest.version ?? 0) + 1;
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
  db: TransactionClient = prisma,
): Promise<{ savedAt: number; version: number } | null> {
  const staged = await db.orm.public.Step.where({ lessonId, retiredAt: null, staged: true })
    .select("createdAt", "version")
    .first();

  return staged && { savedAt: staged.createdAt.getTime(), version: staged.version };
}

export async function lockCurrentLessonVersion(
  tx: TransactionClient,
  lessonId: string,
): Promise<number | null> {
  await queryRows(
    sql`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR NO KEY UPDATE`,
    {},
    tx,
  );

  const current = await tx.orm.public.Step.where((row, tools) =>
    and(
      row.lesson.some((lesson) => lesson.contentStatus.eq("completed")),
      row.lessonId.eq(lessonId),
      isCurrentStep(row, tools),
    ),
  )
    .select("version")
    .first();

  return current?.version ?? null;
}

export async function readCurrentLessonVersion(lessonId: string): Promise<number | null> {
  const current = await prisma.orm.public.Step.where(CURRENT_STEPS)
    .where({ lessonId })
    .select("version")
    .first();

  return current?.version ?? null;
}

/**
 * A replaced question may have been wrong, so it leaves the practice bank once no current screen
 * of a lesson still taught asks it.
 */
export async function retireUnaskedQuestions(
  tx: TransactionClient,
  askedBy: Filter<"Step"> | { itemIds: string[] },
): Promise<void> {
  const unasked = await tx.orm.public.Item.where((item) =>
    and(
      typeof askedBy === "function" ? item.steps.some(askedBy) : item.id.in(askedBy.itemIds),
      item.retiredAt.isNull(),
      item.steps.none((step, tools) =>
        and(
          isCurrentStep(step, tools),
          step.lesson.some((lesson) => lesson.setAsideAt.isNull()),
        ),
      ),
    ),
  )
    .select("id")
    .all();

  if (unasked.length === 0) {
    return;
  }

  const ids = unasked.map(({ id }) => id);

  await lockItems(tx, ids);
  await tx.orm.public.Item.where((row) => row.id.in(ids)).updateAndCount({ retiredAt: new Date() });
}

export async function deleteRetiredSteps({
  now = new Date(),
}: { now?: Date } = {}): Promise<number> {
  const retired: Filter<"Step"> = (step) =>
    step.retiredAt.lt(new Date(now.getTime() - LESSON_PROGRESS_WINDOW_MS));

  await prisma.transaction((tx) => retireUnaskedQuestions(tx, retired));
  const count = await prisma.orm.public.Step.where(retired).deleteAndCount();

  return count;
}
