import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { scopeCompanyKey } from "@zoonk/utils/identity-key";
import { CURRENT_STEPS, startLessonVersion } from "../../library/lessons/lesson-versions";

/**
 * A lesson of a course people already take is never written over: its new version waits as a lesson of its own, in
 * no chapter, so nobody opens it but whoever writes the course. A person's yes moves its screens into the lesson.
 */
const WAITING = "waiting:";

function toWaitingKey({ lessonId, organizationId }: { lessonId: string; organizationId: string }) {
  return scopeCompanyKey({ key: `${WAITING}${lessonId}`, organizationId, teamOnly: true });
}

export type WaitingLesson = {
  id: string;
  isWritten: boolean;
  /** The lesson it takes the place of. */
  lessonId: string;
  title: string;
};

/** The new versions that wait for a yes, of these lessons or of any of the company's. */
export async function listWaitingLessons(
  db: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<WaitingLesson[]> {
  const byKey = new Map(
    lessonIds.map((lessonId) => [toWaitingKey({ lessonId, organizationId }), lessonId]),
  );

  const rows = await db.lesson.findMany({
    select: { contentStatus: true, id: true, identityKey: true, title: true },
    where: { identityKey: { in: [...byKey.keys()] }, organizationId },
  });

  return rows.flatMap(({ contentStatus, id, identityKey, title }) => {
    const lessonId = byKey.get(identityKey);
    return lessonId ? [{ id, isWritten: contentStatus === "completed", lessonId, title }] : [];
  });
}

/** The lesson a waiting one takes the place of. Null for any other lesson. */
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

/** Makes room for the new version of each lesson, in place of one that waited before. */
export async function openWaitingLessons(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<string[]> {
  await dropWaitingLessons(tx, { lessonIds, organizationId });

  const lessons = await tx.lesson.findMany({
    include: { skills: true },
    where: { id: { in: [...lessonIds] }, organizationId },
  });

  const made = await tx.lesson.createManyAndReturn({
    data: lessons.map((lesson) => ({
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      homeChapterId: lesson.homeChapterId,
      identityKey: toWaitingKey({ lessonId: lesson.id, organizationId }),
      language: lesson.language,
      level: lesson.level,
      model: lesson.model,
      normalizedTitle: lesson.normalizedTitle,
      organizationId,
      promptVersion: lesson.promptVersion,
      runId: lesson.runId,
      slug: `${lesson.slug}-${lesson.id}`,
      title: lesson.title,
      visibility: lesson.visibility,
    })),
  });

  const byKey = new Map(made.map(({ id, identityKey }) => [identityKey, id]));

  await tx.lessonSkill.createMany({
    data: lessons.flatMap(({ id, skills }) => {
      const waitingId = byKey.get(toWaitingKey({ lessonId: id, organizationId }));
      return waitingId ? skills.map(({ skillId }) => ({ lessonId: waitingId, skillId })) : [];
    }),
  });

  return made.map(({ id }) => id);
}

/** Nobody wants the new versions anymore, or newer ones take their place. */
export async function dropWaitingLessons(
  tx: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<void> {
  await tx.lesson.deleteMany({
    where: {
      identityKey: { in: lessonIds.map((lessonId) => toWaitingKey({ lessonId, organizationId })) },
      organizationId,
    },
  });
}

/**
 * Puts a waiting version's screens in the place of the lesson's own, as its next version. Whoever started keeps
 * the one they started with.
 */
export async function publishWaitingLesson(
  tx: TransactionClient,
  { id, lessonId }: Pick<WaitingLesson, "id" | "lessonId">,
): Promise<void> {
  const version = await startLessonVersion(tx, lessonId);
  const waiting = await tx.lesson.findUniqueOrThrow({ where: { id } });

  await tx.step.updateMany({
    data: { lessonId, version },
    where: { lessonId: id, ...CURRENT_STEPS },
  });

  await tx.lessonSource.deleteMany({ where: { lessonId } });
  await tx.lessonSource.updateMany({ data: { lessonId }, where: { lessonId: id } });

  await tx.lesson.update({
    data: {
      contentStatus: "completed",
      generatedAt: waiting.generatedAt,
      model: waiting.model,
      promptVersion: waiting.promptVersion,
      runId: waiting.runId,
      spec: waiting.spec ?? undefined,
      specStatus: waiting.specStatus,
      summary: waiting.summary ?? undefined,
    },
    where: { id: lessonId },
  });

  await tx.lesson.delete({ where: { id } });
}
