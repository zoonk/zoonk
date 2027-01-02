import "server-only";
import { type TransactionClient, eq, foundRow, matching, tables } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { moveDrawings } from "../../library/drawings/save-drawing";
import { CURRENT_STEPS, startLessonVersion } from "../../library/lessons/lesson-versions";

/**
 * A lesson of a course people already take is never written over: its new version waits as a lesson of its own, in
 * no chapter, so nobody opens it but whoever writes the course. A person's yes moves its screens into the lesson.
 */
const WAITING = "waiting:";

function toWaitingKey({ lessonId, organizationId }: { lessonId: string; organizationId: string }) {
  return scopeCompanyKey({ key: `${WAITING}${lessonId}`, organizationId, teamOnly: true });
}

export type WaitingLesson = { id: string; isWritten: boolean; lessonId: string; title: string };

export async function listWaitingLessons(
  db: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<WaitingLesson[]> {
  const byKey = new Map(
    lessonIds.map((lessonId) => [toWaitingKey({ lessonId, organizationId }), lessonId]),
  );

  const rows = await db.query.lessons.findMany({
    columns: { contentStatus: true, id: true, identityKey: true, title: true },
    where: { identityKey: { in: [...byKey.keys()] }, organizationId },
  });

  const waiting = new Map(rows.map((row) => [row.identityKey, row]));

  // In the order they were asked for, which is the course's own.
  return [...byKey].flatMap(([key, lessonId]) => {
    const row = waiting.get(key);

    return row
      ? [{ id: row.id, isWritten: row.contentStatus === "completed", lessonId, title: row.title }]
      : [];
  });
}

export function readWaitedLessonId({
  identityKey,
  organizationId,
}: {
  identityKey: string;
  organizationId: string;
}): string | null {
  const prefix = toWaitingKey({ lessonId: "", organizationId });
  return identityKey.startsWith(prefix) ? identityKey.slice(prefix.length) : null;
}

export async function openWaitingLessons(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<string[]> {
  await dropWaitingLessons(tx, { lessonIds, organizationId });

  const lessons = await tx.query.lessons.findMany({
    where: { id: { in: [...lessonIds] }, organizationId },
    with: { skills: true },
  });

  if (lessons.length === 0) {
    return [];
  }

  const made = await tx
    .insert(tables.lessons)
    .values(
      lessons.map((lesson) => ({
        canDo: lesson.canDo,
        coverLine: lesson.coverLine,
        description: lesson.description,
        estimatedMinutes: lesson.estimatedMinutes,
        homeChapterId: lesson.homeChapterId,
        iconId: lesson.iconId,
        identityKey: toWaitingKey({ lessonId: lesson.id, organizationId }),
        language: lesson.language,
        level: lesson.level,
        model: lesson.model,
        normalizedTitle: lesson.normalizedTitle,
        organizationId,
        promptVersion: lesson.promptVersion,
        runId: lesson.runId,
        setTitle: lesson.setTitle,
        slug: `${lesson.slug}-${lesson.id}`,
        title: lesson.title,
        visibility: lesson.visibility,
      })),
    )
    .returning({ id: tables.lessons.id, identityKey: tables.lessons.identityKey });

  const byKey = new Map(made.map(({ id, identityKey }) => [identityKey, id]));

  const rows = lessons.flatMap(({ id, skills }) => {
    const waitingId = byKey.get(toWaitingKey({ lessonId: id, organizationId }));
    return waitingId ? skills.map(({ skillId }) => ({ lessonId: waitingId, skillId })) : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.lessonSkills).values(rows);
  }

  return made.map(({ id }) => id);
}

export async function dropWaitingLessons(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<void> {
  await tx
    .delete(tables.lessons)
    .where(
      matching.lessons({
        identityKey: {
          in: lessonIds.map((lessonId) => toWaitingKey({ lessonId, organizationId })),
        },
        organizationId,
      }),
    );
}

/** As the lesson's next version. Whoever started keeps the one they started with. */
export async function publishWaitingLesson(
  tx: TransactionClient,
  { id, lessonId }: Pick<WaitingLesson, "id" | "lessonId">,
): Promise<void> {
  const version = await startLessonVersion(tx, lessonId);
  const waiting = foundRow(await tx.query.lessons.findFirst({ where: { id } }));

  await tx
    .update(tables.steps)
    .set({ lessonId, version })
    .where(matching.steps({ lessonId: id, ...CURRENT_STEPS }));

  await moveDrawings(tx, { from: id, to: lessonId });

  await tx.delete(tables.lessonSources).where(eq(tables.lessonSources.lessonId, lessonId));

  await tx
    .update(tables.lessonSources)
    .set({ lessonId })
    .where(eq(tables.lessonSources.lessonId, id));

  foundRow(
    await tx
      .update(tables.lessons)
      .set({
        contentStatus: "completed",
        generatedAt: waiting.generatedAt,
        heldBackDrafts: [],
        model: waiting.model,
        promptVersion: waiting.promptVersion,
        runId: waiting.runId,
        setAsideAt: null,
        spec: waiting.spec ?? undefined,
        specStatus: waiting.specStatus,
        summary: waiting.summary ?? undefined,
      })
      .where(eq(tables.lessons.id, lessonId))
      .returning({ id: tables.lessons.id }),
  );

  foundRow(
    await tx
      .delete(tables.lessons)
      .where(eq(tables.lessons.id, id))
      .returning({ id: tables.lessons.id }),
  );
}
