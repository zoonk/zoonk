import "server-only";
import { prisma } from "@zoonk/db";
import { parsePlanChangePayload } from "../../plans/_utils/plan-change-payload";
import { canUndoChange } from "../../plans/_utils/plan-change-view";
import { type WeekBeat, findWeekBeat } from "../../sessions/_utils/week-beat";
import { findOwnedGoal } from "../_utils/owned-goal";
import { findTestOutReceipt } from "./_utils/test-out-receipt";

type RecordedTestOut = {
  /** Whether this receipt still owns the plan's open Undo. */
  canUndo: boolean;
  /** The plan change that skipped its lessons; null when it skipped none. */
  changeId: string | null;
  correct: number;
  lessonsSkipped: number;
  passed: boolean;
  total: number;
  undone: boolean;
  week: WeekBeat | null;
};

export type RecordedTestOutResult =
  | { result: RecordedTestOut; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Read-only recorded result with the undo still available to this receipt. */
export async function getRecordedTestOut({
  chapterId,
  goalId,
  requestId,
}: {
  chapterId: string;
  goalId: string;
  requestId: string;
}): Promise<RecordedTestOutResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const receipt = await findTestOutReceipt({ chapterId, goalId, requestId, userId: owned.userId });

  if (!receipt) {
    return { status: "notFound" };
  }

  const [change, week] = await Promise.all([
    receipt.changeId
      ? prisma.planChange.findFirst({
          include: {
            plan: { select: { version: true } },
            snapshot: { select: { changeId: true } },
          },
          where: { id: receipt.changeId, plan: { goalId } },
        })
      : null,
    findWeekBeat({ activityId: receipt.eventId, userId: owned.userId }),
  ]);

  return {
    result: {
      canUndo: Boolean(
        change?.snapshot &&
        (parsePlanChangePayload(change.payload).pathEffect ||
          change.plan.version === receipt.planVersion) &&
        canUndoChange({ change, planVersion: change.plan.version }),
      ),
      changeId: receipt.changeId,
      correct: receipt.correct,
      lessonsSkipped: receipt.lessonsSkipped,
      passed: receipt.passed,
      total: receipt.total,
      undone: change?.status === "undone",
      week,
    },
    status: "ready",
  };
}
