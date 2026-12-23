import "server-only";
import { type StepWhereInput, type TransactionClient, prisma, sql } from "@zoonk/db";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { libraryRowsVisibleTo } from "../_utils/library-visibility";
import { lockItems } from "../items/lock-items";

/** What a lesson serves next; a screen a learner acts on is found by `stepsPlayableBy` instead. */
export const CURRENT_STEPS = { retiredAt: null, staged: false } as const;

/**
 * Screens a learner may act on by id (answer, hint, ask about, report): any published version of a
 * lesson they can see. A replaced one counts, since `getPlayableLibraryLesson` keeps serving the
 * version they started until its screens are deleted.
 */
export function stepsPlayableBy(userId: string | null): StepWhereInput {
  return { lesson: libraryRowsVisibleTo(userId), staged: false };
}

/** A learner's opened version, replaced or not; null is the current one. */
export function stepsOfVersion(version: number | null): StepWhereInput {
  return version === null ? CURRENT_STEPS : { staged: false, version };
}

export const LESSON_PROGRESS_WINDOW_MS = MS_PER_WEEK;

/** A staged version replaces only an earlier staged one: the current version stays until it's published. */
export async function startLessonVersion(
  tx: TransactionClient,
  lessonId: string,
  { staged = false }: { staged?: boolean } = {},
): Promise<number> {
  const latest = await tx.step.aggregate({ _max: { version: true }, where: { lessonId } });

  await tx.step.updateMany({
    data: { retiredAt: new Date() },
    where: { lessonId, retiredAt: null, ...(staged ? { staged } : {}) },
  });

  return (latest._max.version ?? 0) + 1;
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
  const staged = await db.step.findFirst({
    select: { createdAt: true, version: true },
    where: { lessonId, retiredAt: null, staged: true },
  });

  return staged && { savedAt: staged.createdAt.getTime(), version: staged.version };
}

export async function lockCurrentLessonVersion(
  tx: TransactionClient,
  lessonId: string,
): Promise<number | null> {
  await tx.$queryRaw(
    sql`SELECT id FROM library_lessons WHERE id = ${lessonId}::uuid FOR NO KEY UPDATE`,
  );

  const current = await tx.step.findFirst({
    select: { version: true },
    where: { lesson: { contentStatus: "completed" }, lessonId, ...CURRENT_STEPS },
  });

  return current?.version ?? null;
}

export async function readCurrentLessonVersion(lessonId: string): Promise<number | null> {
  const current = await prisma.step.findFirst({
    select: { version: true },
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
  askedBy: StepWhereInput | { itemIds: string[] },
): Promise<void> {
  const unasked = await tx.item.findMany({
    select: { id: true },
    where: {
      ...("itemIds" in askedBy && { id: { in: askedBy.itemIds } }),
      retiredAt: null,
      steps: {
        none: { ...CURRENT_STEPS, lesson: { setAsideAt: null } },
        ...("itemIds" in askedBy ? {} : { some: askedBy }),
      },
    },
  });

  if (unasked.length === 0) {
    return;
  }

  const ids = unasked.map(({ id }) => id);

  await lockItems(tx, ids);
  await tx.item.updateMany({ data: { retiredAt: new Date() }, where: { id: { in: ids } } });
}

/** A version some class still plays stays until its pin ends, however long ago it was replaced. */
export async function deleteRetiredSteps({
  now = new Date(),
}: { now?: Date } = {}): Promise<number> {
  const before = new Date(now.getTime() - LESSON_PROGRESS_WINDOW_MS);

  await prisma.$transaction((tx) => retireUnaskedQuestions(tx, { retiredAt: { lt: before } }));
  await prisma.lessonPin.deleteMany({ where: { until: { lt: now } } });

  return prisma.$executeRaw`
    DELETE FROM library_steps step
    WHERE step.retired_at < ${before} AND NOT EXISTS (
      SELECT 1 FROM lesson_pins pin
      WHERE pin.lesson_id = step.lesson_id AND pin.version = step.version
    )`;
}
