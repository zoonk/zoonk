import "server-only";
import { type Goal } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { type z } from "zod";
import { testEventContext, trackTestEvents } from "../../../analytics/test-events";
import { owePlanStartLessons } from "../../../follow-ups/owe-goal-lessons";
import { unlessPlanConflict } from "../../../plans/plan-conflict";
import { replanAfterPlacement } from "../../../plans/replan-after-placement";
import { type GoalPlan } from "../../_utils/goal-skill-graph";
import { type FocusTestView } from "../focus-test-contract";
import { type SittingOffer } from "../focus-test-sitting";
import { readFocusTestRecord } from "../focus-test-state";
import { type placementFinishSchema } from "../placement-contract";
import { type PhaseStart } from "../placement-steps";
import { applyPlacement } from "./apply-placement";
import { beginSittingCompletion, closeTestSitting } from "./finish-test-sitting";
import { type PlacementState } from "./load-placement-state";
import { type PlacementAttemptView, type PlacementResult } from "./placement-attempt-record";
import { settleFocusTest } from "./settle-focus-test";

export type PlacementCompletion = {
  areas: PlacementState["areas"];
  attempt?: PlacementAttemptView | null;
  changeId: string | null;
  /** False when the plan has no skills. */
  complete: boolean;
  /** An exam goal's test after this finish, with its result; null for other goals. */
  finish?: z.infer<typeof placementFinishSchema>;
  focusTest: FocusTestView | null;
  heldUntilTomorrow?: true;
  knownSkillIds: string[];
  lessonsSkipped: number;
  phases: PhaseStart[];
  result?: PlacementResult | null;
  testedOutPlanItemIds: string[];
};

/**
 * Applies every answer so far to where the plan starts. An exam goal's sitting stops taking answers first,
 * and its test settles on the plan as it stands after the answers were applied.
 */
export async function completePlacement({
  answered,
  goal,
  plan,
  sittingId,
  timeZone,
}: {
  answered?: number;
  goal: Goal;
  plan: GoalPlan;
  sittingId?: string | null;
  timeZone: string;
}): Promise<{
  completion: PlacementCompletion;
  /** The sitting an exam goal's start would open after this finish. */
  offer: SittingOffer | null;
  state: PlacementState;
} | null> {
  const { id: goalId, userId } = goal;
  const now = new Date();
  const tested = goal.kind === "exam";

  const observed = tested ? readFocusTestRecord(goal)?.sitting?.id : undefined;

  if (answered !== undefined && !sittingId && observed) {
    return null;
  }

  const target = sittingId ?? observed;

  const pending = target
    ? await beginSittingCompletion({ answered, goal, sittingId: target })
    : null;

  if (sittingId && !pending) {
    return null;
  }

  const applied = await applyPlacement({ goalId, now, plan, timeZone, userId });

  if (!applied.changeId && (!goal.planRevealedAt || tested)) {
    await unlessPlanConflict(() => replanAfterPlacement({ goalId, now, timeZone }));
  }

  await owePlanStartLessons({ goalId, userId });

  const closed = pending ? await closeTestSitting({ goal, sittingId: pending, timeZone }) : null;

  if (sittingId && !closed) {
    return null;
  }

  if (closed) {
    trackTestEvents(goal, [
      {
        name: "Test Finished",
        properties: {
          ...testEventContext(goal, {
            attemptId: closed.id,
            questions: closed.questions,
            test: "focus",
          }),
          answered: closed.answered,
          duration_ms: closed.durationMs,
          end: closed.end,
          lessons_skipped: applied.lessonsSkipped,
          levels_skipped: 0,
          parts_left: 0,
          unknowns: closed.dontKnow,
        },
      },
    ]);
  }

  const { offer, state } = tested
    ? await settleFocusTest({
        goalId,
        timeZone,
        today: getDateInTimeZone({ date: now, timeZone }),
        userId,
      })
    : { offer: null, state: applied.state };

  return {
    completion: {
      areas: state.areas,
      changeId: applied.changeId,
      complete: state.complete,
      ...(closed && {
        finish: {
          answered: closed.answered,
          end: closed.end,
          lessonsSkipped: applied.lessonsSkipped,
          unknowns: closed.dontKnow,
        },
      }),
      focusTest: state.focusTest,
      knownSkillIds: state.knownSkillIds,
      lessonsSkipped: applied.lessonsSkipped,
      phases: state.phases,
      testedOutPlanItemIds: applied.testedOutPlanItemIds,
    },
    offer,
    state,
  };
}
