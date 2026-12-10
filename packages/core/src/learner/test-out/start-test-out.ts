import "server-only";
import { prisma } from "@zoonk/db";
import { getRequestPlatform } from "../../analytics/request-platform";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { nextLevelTestOut } from "./_utils/level-topics";
import { pickScopeQuestions } from "./_utils/scope-questions";
import { readQuestionRefs } from "./_utils/test-out-view";
import { type TestOutScope } from "./test-out-contract";
import { testOutEventName } from "./test-out-rules";

export type TestOutStart =
  | { status: "ready"; testOutId: string }
  | {
      analytics: { distinctId: string; goalId: string; platform: AnalyticsPlatform | null };
      status: "write";
      testOutId: string;
      write: { listening: boolean; skillIds: string[] };
    }
  | { decision: RefusedUsage; status: "refused" }
  | { status: "notFound" }
  | { status: "nothingToSkip" }
  | { status: "unauthorized" };

type OpenedSitting =
  | (Exclude<TestOutStart, { status: "write" }> & { questions?: number })
  | (Omit<Extract<TestOutStart, { status: "write" }>, "analytics"> & { recorded: boolean });

function scopeWhere(scope: TestOutScope) {
  return "chapterId" in scope
    ? { chapterId: scope.chapterId, level: null }
    : { chapterId: null, level: scope.level };
}

/**
 * The learner's tap on a test-out: goes on with their open sitting for this scope, or opens one with
 * its questions picked. When questions must be written first it says what, after claiming the AI
 * help the writing costs; the run writing them fills the sitting.
 */
export async function startTestOut({
  goalId,
  scope,
}: {
  goalId: string;
  scope: TestOutScope;
}): Promise<TestOutStart> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;
  const where = { ...scopeWhere(scope), finishedAt: null, goalId, userId };

  const open = await prisma.testOut.findFirst({ orderBy: { createdAt: "desc" }, where });

  if (open && readQuestionRefs(open).length > 0) {
    return { status: "ready", testOutId: open.id };
  }

  const opened = await writeLearnerChange<OpenedSitting>({ userId }, async (tx) => {
    const current = await tx.testOut.findFirst({ orderBy: { createdAt: "desc" }, where });

    if (current && readQuestionRefs(current).length > 0) {
      return unchanged({ status: "ready" as const, testOutId: current.id });
    }

    if (!current && "level" in scope) {
      const latest = await tx.goal.findUnique({ where: { id: goalId, userId } });

      if (latest?.kind !== "language" || !latest.targetLanguage) {
        return unchanged({ status: "notFound" as const });
      }

      const offered = await nextLevelTestOut({
        goal: latest,
        goalId,
        timeZone: getAnswerTimeZone({ goal: latest }),
        tx,
        userId,
      });

      if (offered !== scope.level) {
        return unchanged({ status: "nothingToSkip" as const });
      }
    }

    const picked = await pickScopeQuestions({ goal, scope, tx, userId });

    if (picked.status !== "ready") {
      return unchanged(picked);
    }

    const data = { questions: picked.questions };

    const sitting =
      current ??
      (await tx.testOut.create({ data: { ...data, ...scopeWhere(scope), goalId, userId } }));

    if (picked.write) {
      const viewer = await getEntitlementViewerFor(userId, tx);

      if (!viewer) {
        return unchanged({ status: "unauthorized" as const });
      }

      const { decision, recorded } = await claimUsageInWrite({
        kind: "assist",
        targetId: sitting.id,
        transaction: tx,
        viewer,
      });

      if (decision.status === "unauthorized") {
        return unchanged(decision);
      }

      if (decision.status !== "allowed") {
        return unchanged({ decision, status: "refused" as const });
      }

      return { recorded, status: "write" as const, testOutId: sitting.id, write: picked.write };
    }

    if (current) {
      await tx.testOut.update({ data, where: { id: current.id } });
    }

    return { questions: picked.questions.length, status: "ready" as const, testOutId: sitting.id };
  });

  if (opened.status === "write") {
    if (opened.recorded) {
      revalidateCacheTags([getAllowanceCacheTag(userId)]);
    }

    return {
      analytics: { distinctId: userId, goalId, platform: await getRequestPlatform() },
      status: "write",
      testOutId: opened.testOutId,
      write: opened.write,
    };
  }

  if (opened.status === "ready" && opened.questions) {
    trackTestEvents(goal, [
      {
        name: "Test Started",
        properties: {
          ...testEventContext(goal, {
            attemptId: opened.testOutId,
            questions: opened.questions,
            test: testOutEventName("chapterId" in scope ? scope.chapterId : null),
          }),
          ...("level" in scope && { level: scope.level }),
          resumed: false,
          row: "test_out",
        },
      },
    ]);
  }

  return opened.status === "ready" ? { status: "ready", testOutId: opened.testOutId } : opened;
}
