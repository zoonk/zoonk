import { type GoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
import { createHook } from "workflow";
import { start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { type PlanStepOutcome, retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { claimRunToken, startOnce } from "../_shared/run-token";
import { getPreparationToken } from "../courses/outline-tokens";
import { waitForOutline } from "../courses/wait-for-outline";
import { listPlanOutlines, startAll, startPlanOutline } from "../goals/goal-outlines";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { requestPlanLessonStep } from "./steps/preparation-decision-step";
import {
  createSessionGenerationManifestStep,
  listGoalPreparationStep,
} from "./steps/session-preparation-steps";

export type PlanLessonPreparationInput = {
  goalId: string;
  guest: boolean;
  lessonsAskedAt: number | null;
  userId: string;
};

/**
 * Which of a plan's next lessons to write ahead, in the plan's order. Each is claimed like one the
 * learner asks for, so changing or skipping through a plan never has more written than their
 * allowance covers. A guest gets the one they're about to start.
 */
function claimPlanLessons({
  guest,
  lessonIds,
  userId,
}: {
  guest: boolean;
  lessonIds: readonly string[];
  userId: string;
}): Promise<string[]> {
  return lessonIds
    .slice(0, guest ? 1 : undefined)
    .reduce<Promise<string[]>>(async (previous, lessonId) => {
      const claimed = await previous;
      return (await requestPlanLessonStep({ lessonId, userId })) ? [...claimed, lessonId] : claimed;
    }, Promise.resolve([]));
}

async function startLessonWork({
  analytics,
  input,
  previous,
}: {
  analytics: ContentAnalytics;
  input: PlanLessonPreparationInput;
  previous?: GoalPreparation;
}): Promise<PlanStepOutcome<GoalPreparation | null>> {
  using claim = await claimRunToken(`session-prep:${input.userId}`);

  // The learner's ask and the continuation of its outline wait their turn to select current lessons.
  if (claim.conflict) {
    return input.lessonsAskedAt || previous ? { conflict: true } : { conflict: false, value: null };
  }

  const preparation = await listGoalPreparationStep({ goalId: input.goalId, userId: input.userId });
  const started = new Set(previous?.lessonIds);
  const lessonIds = preparation.lessonIds.filter((id) => !started.has(id));
  const manifest = await createSessionGenerationManifestStep({ goalId: input.goalId, lessonIds });

  if (manifest.conflict) {
    return manifest;
  }

  const planManifest = manifest.value;
  const admitted = new Set(planManifest?.targets.map((target) => target.lessonId));

  const toWrite = await claimPlanLessons({
    guest: input.guest,
    lessonIds: lessonIds.filter((id) => admitted.has(id)),
    userId: input.userId,
  });

  const content = {
    analytics,
    forExam: preparation.forExam,
    planGoalId: input.goalId,
    planManifest,
  };

  await startAll(
    toWrite.map((lessonId) =>
      input.guest
        ? startOnce(
            lessonContentWorkflow,
            [{ ...content, lessonId, wait: "learner" }],
            getLessonContentHookToken(lessonId),
          )
        : start(lessonContentWorkflow, [{ ...content, lessonId }]),
    ),
  );

  const writing = new Set(toWrite);
  const requested = new Set(lessonIds);

  return {
    conflict: false,
    value: {
      ...preparation,
      lessonIds: [...(previous?.lessonIds ?? []), ...toWrite],
      plannedLessonIds: preparation.plannedLessonIds.filter(
        (id) => !requested.has(id) || writing.has(id),
      ),
    },
  };
}

/** Null when another run is already selecting this learner's lessons. */
export function selectPlanLessons({
  analytics,
  input,
}: {
  analytics: ContentAnalytics;
  input: PlanLessonPreparationInput;
}): Promise<GoalPreparation | null> {
  return retryPlanConflicts(startLessonWork, { analytics, input });
}

export async function outlineAndReselect({
  analytics,
  input,
  preparation,
  started,
}: {
  analytics: ContentAnalytics;
  input: PlanLessonPreparationInput;
  preparation: GoalPreparation;
  started: string[];
}): Promise<GoalPreparation | null> {
  const handoff =
    input.lessonsAskedAt === null ? null : createHook({ token: getPreparationToken(input) });

  const skillIds = preparation.standInSkillIds;

  if (skillIds.length === 0) {
    handoff?.dispose();
    return preparation;
  }

  const outlines = await listPlanOutlines({ goalId: input.goalId, skillIds });
  const waiting: string[] = [];

  await startAll(
    outlines.map(async (outline) => {
      const runId = await startPlanOutline({
        analytics,
        forGuest: input.guest,
        outline,
        token: handoff ? getPreparationToken(input, outline.courseId) : undefined,
      });

      started.push(outline.courseId);
      waiting.push(runId);
    }),
  );

  // A later course or personalization can outlive the outline the learner is waiting for.
  handoff?.dispose();
  await startAll(waiting.map((runId) => waitForOutline(runId)));

  return retryPlanConflicts(startLessonWork, { analytics, input, previous: preparation });
}
