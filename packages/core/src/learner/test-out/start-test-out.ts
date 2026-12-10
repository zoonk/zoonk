import "server-only";
import { prisma } from "@zoonk/db";
import { getRequestPlatform } from "../../analytics/request-platform";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { testEventContext, trackTestEvents } from "../../analytics/test-events";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { findOwnedGoal } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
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

function scopeWhere(scope: TestOutScope) {
  return "chapterId" in scope
    ? { chapterId: scope.chapterId, level: null }
    : { chapterId: null, level: scope.level };
}

/**
 * The learner's tap on a test-out: goes on with their open sitting for this scope, or opens one with
 * its questions picked. When questions must be written first it says what, after claiming the AI
 * help a chapter's writing costs; the run writing them fills the sitting.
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

  const picked = await pickScopeQuestions({ goal, scope, tx: prisma, userId });

  if (picked.status !== "ready") {
    return picked;
  }

  if (picked.write && "chapterId" in scope) {
    const decision = await claimAssist();

    if (decision.status === "unauthorized") {
      return decision;
    }

    if (decision.status !== "allowed") {
      return { decision, status: "refused" };
    }
  }

  const sitting = await writeLearnerChange({ userId }, async (tx) => {
    const current = await tx.testOut.findFirst({ orderBy: { createdAt: "desc" }, where });

    if (current && readQuestionRefs(current).length > 0) {
      return unchanged({ id: current.id, started: false });
    }

    const data = { questions: picked.questions };

    const saved = current
      ? await tx.testOut.update({ data, where: { id: current.id } })
      : await tx.testOut.create({ data: { ...data, ...scopeWhere(scope), goalId, userId } });

    return { id: saved.id, started: picked.questions.length > 0 };
  });

  if (sitting.started) {
    trackTestEvents(goal, [
      {
        name: "Test Started",
        properties: {
          ...testEventContext(goal, {
            attemptId: sitting.id,
            questions: picked.questions.length,
            test: testOutEventName("chapterId" in scope ? scope.chapterId : null),
          }),
          ...("level" in scope && { level: scope.level }),
          resumed: false,
          row: "test_out",
        },
      },
    ]);
  }

  return picked.write
    ? {
        analytics: { distinctId: userId, goalId, platform: await getRequestPlatform() },
        status: "write",
        testOutId: sitting.id,
        write: picked.write,
      }
    : { status: "ready", testOutId: sitting.id };
}
