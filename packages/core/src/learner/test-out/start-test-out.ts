import "server-only";
import { type Filter, db, eq, foundRow, sameAs, tables } from "@zoonk/db";
import { getRequestPlatform } from "../../analytics/request-platform";
import { type AnalyticsPlatform } from "../../analytics/shared-properties";
import { trackTestEvents } from "../../analytics/test-events";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { type RefusedUsage } from "../../entitlements/contract";
import {
  type QuestionWritingClaim,
  claimQuestionWritingInWrite,
} from "../../entitlements/question-writing";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { isLevelTestOutOffered } from "./_utils/level-topics";
import { pickScopeQuestions } from "./_utils/scope-questions";
import { testOutStartedEvent } from "./_utils/started-event";
import { readQuestionRefs } from "./_utils/test-out-view";
import { type TestOutScope } from "./test-out-contract";
import { TEST_OUT_QUESTIONS_PER_SKILL } from "./test-out-rules";

export type TestOutStart =
  | { status: "ready"; testOutId: string }
  | {
      analytics: {
        distinctId: string;
        goalId: string;
        /** The company's hold the writing is on, which the run writing the questions ends. */
        holdId?: string;
        platform: AnalyticsPlatform | null;
      };
      status: "write";
      testOutId: string;
      write: { claim: QuestionWritingClaim; listening: boolean; skillIds: string[] };
    }
  | { decision: RefusedUsage; status: "refused" }
  | { status: "notFound" }
  | { status: "nothingToSkip" }
  | { status: "unauthorized" };

type OpenedSitting =
  | (Exclude<TestOutStart, { status: "write" }> & { questions?: number })
  | (Omit<Extract<TestOutStart, { status: "write" }>, "analytics"> & {
      holdId?: string;
      recorded: boolean;
    });

function toScopeColumns(scope: TestOutScope) {
  return "chapterId" in scope
    ? { chapterId: scope.chapterId, level: null }
    : { chapterId: null, level: scope.level };
}

/**
 * The learner's tap on a test-out: goes on with their open sitting for this scope, or opens one with
 * its questions picked. When questions must be written first it says what, after claiming what
 * writing them costs; the run writing them fills the sitting.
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
  const scoped = toScopeColumns(scope);

  const where = {
    chapterId: sameAs(scoped.chapterId),
    finishedAt: { isNull: true },
    goalId,
    level: sameAs(scoped.level),
    userId,
  } satisfies Filter<"testOuts">;

  const open = await db.query.testOuts.findFirst({ orderBy: { createdAt: "desc" }, where });

  if (open && readQuestionRefs(open).length > 0) {
    return { status: "ready", testOutId: open.id };
  }

  const opened = await writeLearnerChange<OpenedSitting>({ userId }, async (tx) => {
    const current = await tx.query.testOuts.findFirst({ orderBy: { createdAt: "desc" }, where });

    if (current && readQuestionRefs(current).length > 0) {
      return unchanged({ status: "ready" as const, testOutId: current.id });
    }

    if (!current && "level" in scope) {
      const latest = await tx.query.goals.findFirst({ where: { id: goalId, userId } });

      if (latest?.kind !== "language" || !latest.targetLanguage) {
        return unchanged({ status: "notFound" as const });
      }

      const offered = await isLevelTestOutOffered({
        goal: latest,
        goalId,
        level: scope.level,
        timeZone: getAnswerTimeZone({ goal: latest }),
        tx,
        userId,
      });

      if (!offered) {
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
      foundRow(
        await tx
          .insert(tables.testOuts)
          .values({ ...data, ...scoped, goalId, userId })
          .returning(),
      );

    if (picked.write) {
      const viewer = await getEntitlementViewerFor(userId, tx);

      if (!viewer) {
        return unchanged({ status: "unauthorized" as const });
      }

      const { listening, skillIds } = picked.write;
      const recordings = listening ? 1 : 0;

      const admission = await claimQuestionWritingInWrite({
        goalId,
        questions: (skillIds.length + recordings) * TEST_OUT_QUESTIONS_PER_SKILL,
        recordings,
        targetId: sitting.id,
        transaction: tx,
        viewer,
      });

      if (admission.status !== "allowed") {
        return unchanged(admission);
      }

      const { claim, holdId, recorded } = admission;

      return {
        holdId,
        recorded,
        status: "write" as const,
        testOutId: sitting.id,
        write: { claim, listening, skillIds },
      };
    }

    if (current) {
      foundRow(
        await tx
          .update(tables.testOuts)
          .set(data)
          .where(eq(tables.testOuts.id, current.id))
          .returning({ id: tables.testOuts.id }),
      );
    }

    return { questions: picked.questions.length, status: "ready" as const, testOutId: sitting.id };
  });

  if (opened.status === "write") {
    if (opened.recorded) {
      revalidateCacheTags([getAllowanceCacheTag(userId)]);
    }

    return {
      analytics: {
        distinctId: userId,
        goalId,
        holdId: opened.holdId,
        platform: await getRequestPlatform(),
      },
      status: "write",
      testOutId: opened.testOutId,
      write: opened.write,
    };
  }

  if (opened.status === "ready" && opened.questions) {
    trackTestEvents(goal, [
      testOutStartedEvent(goal, { ...scoped, id: opened.testOutId }, opened.questions),
    ]);
  }

  return opened.status === "ready" ? { status: "ready", testOutId: opened.testOutId } : opened;
}
