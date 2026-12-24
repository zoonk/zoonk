import "server-only";
import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import { logWarning } from "@zoonk/utils/logger";
import { testEventContext, testSkipRow, trackTestEvents } from "../../analytics/test-events";
import { owePlanStartLessons } from "../../follow-ups/owe-goal-lessons";
import { withOnboardingMissions } from "../../onboarding-missions/with-onboarding-missions";
import { loadPlacementPlan } from "../_utils/goal-skill-graph";
import { findOwnedGoal, getAnswerTimeZone } from "../_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../_utils/write-learner-change";
import { type PlacementCompletion, completePlacement } from "./_utils/complete-placement";
import { loadCoursePlacementTopics } from "./_utils/course-placement-offer";
import { finishPlacementAttempt } from "./_utils/finish-placement-attempt";
import { getCourseOffer, readPlacementAttempt } from "./_utils/placement-attempt-record";
import { loadGoalExam } from "./_utils/placement-goal-exam";
import { type PlacementCompletionInput } from "./placement-contract";
import { getScratchAreaStarts } from "./placement-steps";

export type FinishPlacementResult =
  | { completion: PlacementCompletion; status: "ready" }
  | { status: "notFound" }
  | { status: "staleAttempt" }
  | { status: "unauthorized" }
  | { status: "unavailable" };

async function declinePlacement(goal: Goal) {
  const declined = await writeLearnerChange(
    { planInputs: true, userId: goal.userId },
    async (tx) => {
      const current = await tx.query.goals.findFirst({ where: { id: goal.id } });
      const details = isJsonObject(current?.details) ? current.details : {};

      if (!current || details.placementDeclined === true) {
        return unchanged(null);
      }

      foundRow(
        await tx
          .update(tables.goals)
          .set({ details: { ...details, placementDeclined: true } })
          .where(eq(tables.goals.id, goal.id))
          .returning({ id: tables.goals.id }),
      );

      return current;
    },
  );

  if (!declined || declined.kind !== "learn") {
    return;
  }

  const { data: topics, error } = await safeAsync(() => loadCoursePlacementTopics(goal.id));

  if (error) {
    logWarning("Reading placement topics for the skipped test's event failed", error);
  }

  const { attempt } = readPlacementAttempt(declined);

  const questions =
    attempt?.search.questions ?? getCourseOffer(topics?.length ?? 0)?.questions ?? null;

  trackTestEvents(declined, [
    {
      name: "Test Skipped",
      properties: {
        ...testEventContext(declined, {
          attemptId: attempt?.id,
          parts: 1,
          questions,
          test: "course",
        }),
        row: testSkipRow(declined, attempt?.id),
      },
    },
  ]);
}

/**
 * May stop before placement settles; starting from scratch also disables first-week placement
 * questions. `unavailable`: an exam goal's Focus test has no "from scratch", only "Skip for now",
 * which is a finish with nothing answered.
 */
type PlacementFinish = { goalId: string; input: PlacementCompletionInput };

export function finishGoalPlacement(request: PlacementFinish) {
  return withOnboardingMissions({
    done: ["ready"],
    goalId: request.goalId,
    write: () => finishOwnPlacement(request),
  });
}

async function finishOwnPlacement({
  goalId,
  input,
}: PlacementFinish): Promise<FinishPlacementResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (input.fromScratch && owned.goal.kind === "exam") {
    return { status: "unavailable" };
  }

  if (input.attemptId && owned.goal.kind !== "exam") {
    const completion =
      owned.goal.kind === "learn" && !input.fromScratch
        ? await finishPlacementAttempt({
            answered: input.answered,
            attemptId: input.attemptId,
            goal: owned.goal,
            part: input.part,
            timeZone: getAnswerTimeZone({ goal: owned.goal, timeZone: input.timeZone }),
          })
        : null;

    return completion ? { completion, status: "ready" } : { status: "staleAttempt" };
  }

  const plan = await loadPlacementPlan(goalId);

  if (input.fromScratch) {
    await declinePlacement(owned.goal);
    await owePlanStartLessons({ goalId, userId: owned.userId });

    const exam = owned.goal.kind === "exam" ? await loadGoalExam(goalId, db) : null;

    return {
      completion: {
        areas: getScratchAreaStarts(plan.skills).map((area) => ({
          ...area,
          colorKey: area.area ? (exam?.test?.colorFor(area.area) ?? null) : null,
        })),
        changeId: null,
        complete: plan.skills.length > 0,
        focusTest: null,
        knownSkillIds: [],
        lessonsSkipped: 0,
        testedOutPlanItemIds: [],
      },
      status: "ready",
    };
  }

  const finished = await completePlacement({
    answered: input.answered,
    goal: owned.goal,
    plan,
    sittingId: input.attemptId,
    timeZone: getAnswerTimeZone({ goal: owned.goal, timeZone: input.timeZone }),
  });

  return finished
    ? { completion: finished.completion, status: "ready" }
    : { status: "staleAttempt" };
}
