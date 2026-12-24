import "server-only";
import { createHash } from "node:crypto";
import { and, countRows, listOf, prisma } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { readRequestOwner } from "./_utils/request-owner";
import { findGoalAnswer } from "./answer-course";

const KEY_HASH_LENGTH = 16;

/** Which request and files a first stop is about: the same ones never make a second. */
export type FirstStopTarget = { draftId: string; goalId: string; key: string; language: string };

/** Whose first stop it is as it's saved. */
export async function readFirstStopOwner({ draftId }: FirstStopTarget) {
  const owner = await readRequestOwner(draftId);

  if (!owner) {
    throw new Error("The request a first stop was written for is gone.");
  }

  return owner;
}

function getFirstStopKey({ id, sourceIds }: { id: string; sourceIds: readonly string[] }): string {
  const files = createHash("sha256").update(sourceIds.join(",")).digest("hex");
  return `brand-first-stop:${id}:${files.slice(0, KEY_HASH_LENGTH)}`;
}

async function isFirstLessonReady(chapterId: string): Promise<boolean> {
  const first = await prisma.orm.public.ChapterLesson.where({ chapterId })
    .orderBy((place) => place.position.asc())
    .select("lessonId")
    .include("lesson", (lesson) => lesson.select("contentStatus"))
    .first();

  return first?.lesson?.contentStatus === "completed";
}

async function isPlaced({ goalId, key }: { goalId: string; key: string }): Promise<boolean> {
  const placed = await countRows(
    prisma.orm.public.PlanItem.where((row) =>
      and(
        row.lesson.some((lesson) => lesson.identityKey.eq(key)),
        row.plan.some((plan) => plan.goalId.eq(goalId)),
      ),
    ),
  );

  return placed > 0;
}

/** Whether whoever finishes the first stop now would find lesson 1 still being written. */
export async function needsPractice(goalId: string): Promise<boolean> {
  const answer = await findGoalAnswer(goalId);
  return answer !== null && !(await isFirstLessonReady(answer.course.chapterId));
}

/**
 * Internal: the goal must come from its own authorized run. Null when the plan needs no first stop:
 * it has it already, or
 * nobody sent a file and lesson 1 is already written, so the person starts on it at once.
 */
export async function findFirstStop({
  goalId,
  requestId,
}: {
  goalId: string;
  /** A later request that opened the same plan; the one the goal started from by default. */
  requestId?: string;
}): Promise<FirstStopTarget | null> {
  const goal = await prisma.orm.public.Goal.where({ id: goalId })
    .select("onboardingDraftId", "organizationId", "userId")
    .first();

  const isLater = requestId !== undefined;

  // The goal's own request is its own run's work.
  if (isLater && requestId === goal?.onboardingDraftId) {
    return null;
  }

  const draftId = requestId ?? goal?.onboardingDraftId;

  const draft =
    goal?.organizationId && draftId
      ? await prisma.orm.public.OnboardingDraft.where({
          id: draftId,
          organizationId: goal.organizationId,
          userId: goal.userId,
        }).first()
      : null;

  const sourceIds = listOf(draft?.sourceIds ?? null);

  if (!goal || !draft || (isLater && sourceIds.length === 0)) {
    return null;
  }

  const answer = await findGoalAnswer(goalId);

  if (!answer) {
    return null;
  }

  if (sourceIds.length === 0 && (await isFirstLessonReady(answer.course.chapterId))) {
    return null;
  }

  const key = getFirstStopKey({ id: draft.id, sourceIds });

  if (await isPlaced({ goalId, key: scopeIdentityKey({ key, ownerId: goal.userId }) })) {
    return null;
  }

  return { draftId: draft.id, goalId, key, language: draft.language };
}
