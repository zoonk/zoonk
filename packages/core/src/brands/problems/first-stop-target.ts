import "server-only";
import { createHash } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { readRequestOwner } from "./_utils/request-owner";
import { findGoalAnswer } from "./find-answer";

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
  const first = await db.query.chapterLessons.findFirst({
    columns: {},
    orderBy: { position: "asc" },
    where: { chapterId },
    with: { lesson: { columns: { contentStatus: true } } },
  });

  return first?.lesson.contentStatus === "completed";
}

async function isPlaced({ goalId, key }: { goalId: string; key: string }): Promise<boolean> {
  const placed = await db.$count(
    tables.planItems,
    matching.planItems({ lesson: { identityKey: key }, plan: { goalId } }),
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
  const goal = await db.query.goals.findFirst({
    columns: { onboardingDraftId: true, organizationId: true, userId: true },
    where: { id: goalId },
  });

  const isLater = requestId !== undefined;

  // The goal's own request is its own run's work.
  if (isLater && requestId === goal?.onboardingDraftId) {
    return null;
  }

  const draftId = requestId ?? goal?.onboardingDraftId;

  const draft =
    goal?.organizationId && draftId
      ? await db.query.onboardingDrafts.findFirst({
          where: { id: draftId, organizationId: goal.organizationId, userId: goal.userId },
        })
      : null;

  if (!goal || !draft || (isLater && draft.sourceIds.length === 0)) {
    return null;
  }

  const answer = await findGoalAnswer(goalId);

  if (!answer) {
    return null;
  }

  if (draft.sourceIds.length === 0 && (await isFirstLessonReady(answer.course.chapterId))) {
    return null;
  }

  const key = getFirstStopKey(draft);

  if (await isPlaced({ goalId, key: scopeIdentityKey({ key, ownerId: goal.userId }) })) {
    return null;
  }

  return { draftId: draft.id, goalId, key, language: draft.language };
}
