import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { getRequestPlatform } from "../analytics/request-platform";
import { type AnalyticsPlatform } from "../analytics/shared-properties";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { claimUsageInTransaction } from "../entitlements/_utils/claim-usage-in-transaction";
import {
  getEntitlementViewer,
  getEntitlementViewerFor,
} from "../entitlements/_utils/entitlement-viewer";
import { lockLessonWriters } from "../entitlements/_utils/lesson-writers";
import { lockUsageForViewer } from "../entitlements/_utils/usage-lock";
import { type UsageDecision } from "../entitlements/contract";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { isVisibleTo, loadRowsViewer } from "../library/_utils/library-visibility";
import {
  type LessonGenerationState,
  getLessonGenerationState,
} from "../library/generation/lesson-generation-state";
import { isSecondTakeIdentityKey } from "../library/second-takes/second-take-identity";
import { getLearnerSession } from "../users/get-session";
import { findViewerLesson } from "./_utils/viewer-lesson";

/** generating follows the existing stream; start requires a caller-started run. setAside must never restart generation. */
export type LessonGenerationRequest =
  | { status: "ready" }
  | { generationId: string; status: "generating" }
  | {
      analytics: {
        distinctId: string;
        goalId: string | undefined;
        platform: AnalyticsPlatform | null;
      };
      forExam: boolean;
      lessonId: string;
      status: "start";
    }
  | { decision: Exclude<UsageDecision, { status: "allowed" | "unauthorized" }>; status: "refused" }
  | { status: "setAside" }
  | { status: "notFound" }
  | { status: "unauthorized" };

type AskedLesson = {
  goalId?: string;
  lessonId: string;
  /** The company's site the learner is on, where only that company's goals exist. */
  organizationId?: string | null;
  userId: string;
};

/**
 * The goal the lesson is written for: the one the learner opened it from, else their current one,
 * unless only another of their goals holds it.
 */
async function findLessonGoal({ goalId, lessonId, organizationId, userId }: AskedLesson) {
  const [activeId, holders] = await Promise.all([
    findActiveGoalId(userId, undefined, prisma, organizationId),
    prisma.goal.findMany({
      orderBy: { updatedAt: "desc" },
      select: { id: true, kind: true },
      where: {
        organizationId: organizationId ?? undefined,
        plan: { items: { some: { lessonId } } },
        userId,
      },
    }),
  ]);

  const holder =
    holders.find(({ id }) => id === goalId) ??
    holders.find(({ id }) => id === activeId) ??
    holders[0];

  if (holder) {
    return holder;
  }

  return activeId
    ? prisma.goal.findUnique({ select: { id: true, kind: true }, where: { id: activeId } })
    : null;
}

type Stop = Exclude<LessonGenerationRequest, { status: "start" }>;

function existingGeneration(state: LessonGenerationState | null): Stop | null {
  if (!state) {
    return { status: "notFound" };
  }

  if (state.status === "ready") {
    return { status: "ready" };
  }

  if (state.status === "generating") {
    return { generationId: state.runId, status: "generating" };
  }

  // A lesson no run will write must not consume a lesson allowance.
  if (state.status === "failed" && state.setAside) {
    return { status: "setAside" };
  }

  return null;
}

/**
 * A guest's one new lesson is held for the lesson they start next. When their path moves before
 * they start it (an answer, or the plan their goal built), the lesson asked for next takes it, once,
 * so moves never write a guest more than one lesson they don't play.
 */
async function releaseUnstartedGuestLesson({
  lessonId,
  transaction,
  userId,
}: {
  lessonId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<void> {
  await transaction.$executeRaw`
    UPDATE usage_records SET released_at = NOW(), target_id = id
    WHERE user_id = ${userId}::uuid AND kind = 'lesson_start' AND generated
      AND counted_at IS NULL AND released_at IS NULL AND target_id <> ${lessonId}::uuid
      AND NOT EXISTS (
        SELECT 1 FROM usage_records AS released
        WHERE released.user_id = ${userId}::uuid AND released.kind = 'lesson_start'
          AND released.generated AND released.released_at IS NOT NULL
      )
  `;
}

async function admitWriting({
  goalId,
  lessonId,
  preparing,
  userId,
}: {
  goalId: string | null;
  lessonId: string;
  preparing: boolean;
  userId: string;
}): Promise<Stop | null> {
  const viewer = await (preparing ? getEntitlementViewerFor(userId) : getEntitlementViewer());

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const result = await writeLearnerChange<Stop | null>({ userId }, async (transaction) => {
    await lockUsageForViewer({ transaction, userId });
    const joined = await lockLessonWriters(transaction, [lessonId], userId);
    const state = existingGeneration(await getLessonGenerationState(lessonId, transaction));

    if (state) {
      return unchanged(state);
    }

    if (joined.has(lessonId)) {
      return unchanged(null);
    }

    if (preparing && viewer.isGuest) {
      await releaseUnstartedGuestLesson({ lessonId, transaction, userId });
    }

    const { decision, recorded } = await claimUsageInTransaction({
      generated: true,
      kind: "lessonStart",
      now: new Date(),
      preparing,
      subject: { goalId },
      targetId: lessonId,
      transaction,
      viewer,
    });

    if (decision.status === "unauthorized") {
      return unchanged(decision);
    }

    if (decision.status !== "allowed") {
      return unchanged({ decision, status: "refused" });
    }

    return recorded ? null : unchanged(null);
  });

  if (!result) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result;
}

async function requestFor({
  allowSecondTake = false,
  preparing,
  identityKey,
  platform,
  ...asked
}: AskedLesson & {
  allowSecondTake?: boolean;
  preparing: boolean;
  identityKey: string;
  platform: AnalyticsPlatform | null;
}): Promise<LessonGenerationRequest> {
  const { lessonId, userId } = asked;
  const state = await getLessonGenerationState(lessonId);

  const existing = existingGeneration(state);

  if (existing) {
    return existing;
  }

  if (!allowSecondTake && isSecondTakeIdentityKey(identityKey)) {
    return { status: "notFound" };
  }

  const goal = await findLessonGoal(asked);

  const stopped = await admitWriting({ goalId: goal?.id ?? null, lessonId, preparing, userId });

  if (stopped) {
    return stopped;
  }

  return {
    analytics: { distinctId: userId, goalId: goal?.id, platform },
    forExam: goal?.kind === "exam",
    lessonId,
    status: "start",
  };
}

/** A learner-requested lesson is counted before its work; replaying its admitted target is free. */
export async function requestLessonGeneration({
  goalId,
  lessonId,
}: {
  /** The goal the learner opened the lesson from, checked against their own. */
  goalId?: string;
  lessonId: string;
}): Promise<LessonGenerationRequest> {
  const [viewer, session] = await Promise.all([findViewerLesson(lessonId), getLearnerSession()]);

  if (viewer.status !== "ready") {
    return viewer;
  }

  return requestFor({
    goalId,
    identityKey: viewer.lesson.identityKey,
    lessonId,
    organizationId: session?.site?.organizationId,
    platform: await getRequestPlatform(),
    preparing: false,
    userId: viewer.userId,
  });
}

/** Internal preparation reserves work, not a learner start; `userId` comes from the write that owes it. */
export async function requestLessonGenerationFor({
  allowSecondTake,
  lessonId,
  userId,
}: {
  allowSecondTake?: boolean;
  lessonId: string;
  userId: string;
}): Promise<LessonGenerationRequest> {
  const lesson = await prisma.lesson.findUnique({
    select: { identityKey: true, organizationId: true, ownerId: true, visibility: true },
    where: { id: lessonId },
  });

  const viewer = lesson && (await loadRowsViewer({ rows: [lesson], viewerId: userId }));

  if (!viewer || !isVisibleTo({ row: lesson, viewer })) {
    return { status: "notFound" };
  }

  return requestFor({
    allowSecondTake,
    identityKey: lesson.identityKey,
    lessonId,
    platform: null,
    preparing: true,
    userId,
  });
}
