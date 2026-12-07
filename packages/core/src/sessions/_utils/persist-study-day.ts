import "server-only";
import { prisma } from "@zoonk/db";
import { markLearnerChanged, markPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { PlanConflictError } from "../../plans/plan-conflict";
import { getItemKey } from "../../plans/planner/plan-items";
import { oweMockCatchUp } from "../../plans/replan-after-mock";
import { type PlannedStudyDay, getPlanAllocationBlocks } from "./plan-study-day";
import { prepareSelectedPlanSave, saveSelectedPlan } from "./save-selected-plan";
import { keepSayItsWithinDay } from "./say-it-day-limit";
import { type SelectedDayPlan } from "./selected-day-plan";
import { isSelectedPlanCurrent } from "./selected-plan-current";
import { type SessionDayContext } from "./session-placement";

/** Duplicate/stale opens must roll back their early marks as well as domain rows. */
class StudyDayUnchangedError extends Error {
  override name = "StudyDayUnchangedError";
  readonly status: "exists" | "stale";
  constructor(status: "exists" | "stale") {
    super(status);
    this.status = status;
  }
}

/** Commits plan state, notice, session, and bound block ids atomically. */
export async function persistStudyDay({
  context: day,
  planned,
  selection,
}: {
  context: SessionDayContext;
  planned: PlannedStudyDay;
  selection: SelectedDayPlan;
}): Promise<{ status: "created"; sessionId: string } | { status: "exists" | "stale" }> {
  const key = { goalId: day.goal.id, localDate: day.localDate, userId: day.userId };

  const persistsPlan =
    getPlanAllocationBlocks(planned).length > 0 ||
    selection.computed !== null ||
    selection.inputKeyUpdate !== undefined;

  const prepared = await prepareSelectedPlanSave({ selection, shown: persistsPlan });

  try {
    return await prisma.$transaction(async (tx) => {
      if (persistsPlan) {
        await markPlansChanged(tx, { planIds: [selection.context.plan.id] });
      } else {
        await markLearnerChanged(tx, { userId: day.userId });
      }

      const exists = await tx.studySession.findUnique({
        select: { id: true },
        where: { userGoalDate: key },
      });

      if (exists) {
        throw new StudyDayUnchangedError("exists");
      }

      if (!(await isSelectedPlanCurrent({ increment: Number(persistsPlan), selection, tx }))) {
        throw new StudyDayUnchangedError("stale");
      }

      await saveSelectedPlan({ context: selection.context, prepared, tx });

      const { version: planVersion } = await tx.plan.findUniqueOrThrow({
        select: { version: true },
        where: { id: selection.context.plan.id },
      });

      const rows = await tx.planItem.findMany({ where: { planId: selection.context.plan.id } });
      const ids = new Map(rows.map((item) => [getItemKey(item), item.id]));

      const { count } = await tx.studySession.createMany({
        data: [
          {
            ...key,
            freshStart: planned.input.freshStart,
            missions: planned.missions,
            planVersion,
            plannedMinutes: planned.plannedMinutes,
            remedialGeneration: planned.remedialGeneration,
          },
        ],
        skipDuplicates: true,
      });

      if (count === 0) {
        throw new StudyDayUnchangedError("exists");
      }

      const session = await tx.studySession.findUniqueOrThrow({
        select: { id: true },
        where: { userGoalDate: key },
      });

      const blocks = await keepSayItsWithinDay({
        blocks: planned.blocks,
        localDate: day.localDate,
        tx,
        userId: day.userId,
      });

      await tx.studySessionBlock.createMany({
        data: blocks.map((block, position) => {
          const id = block.payload.planItemKey
            ? ids.get(block.payload.planItemKey)
            : block.payload.planItemId;

          if (block.payload.planItemKey && !id) {
            throw new StudyDayUnchangedError("stale");
          }

          return {
            ...block,
            payload: { ...block.payload, planItemId: id ?? null },
            position,
            sessionId: session.id,
          };
        }),
      });

      await oweMockCatchUp({ goal: day.goal, now: day.now, timeZone: day.timeZone, tx });
      return { sessionId: session.id, status: "created" };
    });
  } catch (error) {
    if (error instanceof StudyDayUnchangedError) {
      return { status: error.status };
    }

    if (error instanceof PlanConflictError) {
      return { status: "stale" };
    }

    throw error;
  }
}
