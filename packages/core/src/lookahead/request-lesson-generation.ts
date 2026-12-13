import "server-only";
import { prisma } from "@zoonk/db";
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
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { isVisibleTo } from "../library/_utils/library-visibility";
import {
  type LessonGenerationState,
  getLessonGenerationState,
} from "../library/generation/lesson-generation-state";
import { isSecondTakeIdentityKey } from "../library/second-takes/second-take-identity";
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

async function getActiveGoal(userId: string) {
  const profile = await prisma.userLearningProfile.findUnique({
    select: { activeGoal: { select: { id: true, kind: true } } },
    where: { userId },
  });

  return profile?.activeGoal ?? null;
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

async function admitWriting({
  lessonId,
  preparing,
  userId,
}: {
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

    const { decision, recorded } = await claimUsageInTransaction({
      generated: true,
      kind: "lessonStart",
      now: new Date(),
      preparing,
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
  lessonId,
  platform,
  userId,
}: {
  allowSecondTake?: boolean;
  preparing: boolean;
  identityKey: string;
  lessonId: string;
  platform: AnalyticsPlatform | null;
  userId: string;
}): Promise<LessonGenerationRequest> {
  const state = await getLessonGenerationState(lessonId);

  const existing = existingGeneration(state);

  if (existing) {
    return existing;
  }

  if (!allowSecondTake && isSecondTakeIdentityKey(identityKey)) {
    return { status: "notFound" };
  }

  const stopped = await admitWriting({ lessonId, preparing, userId });

  if (stopped) {
    return stopped;
  }

  const goal = await getActiveGoal(userId);

  return {
    analytics: { distinctId: userId, goalId: goal?.id, platform },
    forExam: goal?.kind === "exam",
    lessonId,
    status: "start",
  };
}

/** A learner-requested lesson is counted before its work; replaying its admitted target is free. */
export async function requestLessonGeneration({
  lessonId,
}: {
  lessonId: string;
}): Promise<LessonGenerationRequest> {
  const viewer = await findViewerLesson(lessonId);

  if (viewer.status !== "ready") {
    return viewer;
  }

  return requestFor({
    identityKey: viewer.lesson.identityKey,
    lessonId,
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
    select: { identityKey: true, ownerId: true, visibility: true },
    where: { id: lessonId },
  });

  if (!lesson || !isVisibleTo({ row: lesson, viewerId: userId })) {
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
