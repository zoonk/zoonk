import { type GoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
import { type PlanGenerationManifest } from "@zoonk/core/lookahead/speculative-lessons";
import { createHook } from "workflow";
import { getRun, start } from "workflow/api";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { type PlanStepOutcome, retryPlanConflicts } from "../_shared/plan-conflict-retry";
import { claimRunToken, startOnce, waitForRun } from "../_shared/run-token";
import { type CourseOutlineResult } from "../courses/course-outline-workflow";
import { getPreparationToken } from "../courses/outline-tokens";
import { listPlanOutlines, startAll, startPlanOutline } from "../goals/goal-outlines";
import { getLessonContentHookToken } from "../lessons/lesson-content-result";
import { lessonContentWorkflow } from "../lessons/lesson-content-workflow";
import { requestGuestLessonStep } from "./steps/preparation-decision-step";
import {
  createSessionGenerationManifestStep,
  ensureOpenSetStep,
  listGoalPreparationStep,
} from "./steps/session-preparation-steps";

export type PlanLessonPreparationInput = {
  goalId: string;
  guest: boolean;
  lessonsAskedAt: number | null;
  userId: string;
};

async function startGuestLesson({
  analytics,
  input,
  lessonId,
  planManifest,
}: {
  analytics: ContentAnalytics;
  input: PlanLessonPreparationInput;
  lessonId: string | undefined;
  planManifest: PlanGenerationManifest | null;
}): Promise<void> {
  if (!lessonId) {
    return;
  }

  const lesson = await requestGuestLessonStep({
    lessonId,
    platform: analytics.platform ?? null,
    userId: input.userId,
  });

  if (lesson) {
    const plan = planManifest ? { planGoalId: input.goalId, planManifest } : {};

    await startOnce(
      lessonContentWorkflow,
      [{ ...lesson, ...plan, analytics, wait: "learner" }],
      getLessonContentHookToken(lessonId),
    );
  }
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
  const started = new Set([...(previous?.lessonIds ?? []), ...(previous?.laterLessonIds ?? [])]);
  const lessonIds = preparation.lessonIds.filter((id) => !started.has(id));
  const laterLessonIds = preparation.laterLessonIds.filter((id) => !started.has(id));

  const manifest = await createSessionGenerationManifestStep({
    goalId: input.goalId,
    lessonIds: [...lessonIds, ...laterLessonIds],
  });

  if (manifest.conflict) {
    return manifest;
  }

  const planManifest = manifest.value;
  const admitted = new Set(planManifest?.targets.map((target) => target.lessonId));
  const soon = lessonIds.filter((id) => admitted.has(id));
  const later = laterLessonIds.filter((id) => admitted.has(id));

  if (input.guest) {
    const [next] = soon;

    await startGuestLesson({ analytics, input, lessonId: next, planManifest });
  } else {
    const content = {
      analytics,
      forExam: preparation.forExam,
      planGoalId: input.goalId,
      planManifest,
    };

    await startAll([
      ...soon.map((lessonId) => start(lessonContentWorkflow, [{ ...content, lessonId }])),
      ...later.map((lessonId) =>
        start(lessonContentWorkflow, [{ ...content, lessonId, wait: "later" }]),
      ),
    ]);
  }

  const requested = new Set([...lessonIds, ...laterLessonIds]);

  return {
    conflict: false,
    value: {
      ...preparation,
      laterLessonIds: [...(previous?.laterLessonIds ?? []), ...later],
      lessonIds: [...(previous?.lessonIds ?? []), ...soon],
      plannedLessonIds: preparation.plannedLessonIds.filter(
        (id) => !requested.has(id) || admitted.has(id),
      ),
    },
  };
}

async function readNextOutlineRunStep(runId: string): Promise<string | null> {
  "use step";

  const result = await getRun<CourseOutlineResult>(runId).returnValue;
  return "nextRunId" in result ? (result.nextRunId ?? null) : null;
}

async function waitForOutline(runId: string): Promise<void> {
  if (!(await waitForRun(runId))) {
    return;
  }

  const nextRunId = await readNextOutlineRunStep(runId);

  if (nextRunId) {
    await waitForOutline(nextRunId);
  }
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
  const needed = new Set(skillIds);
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

      if (
        outline.bands.some(
          (band) =>
            band.skills.some((skill) => needed.has(skill.id)) ||
            band.extend?.some(({ skill }) => needed.has(skill.id)),
        )
      ) {
        waiting.push(runId);
      }
    }),
  );

  // A later course or personalization can outlive the outline the learner is waiting for.
  handoff?.dispose();
  await startAll(waiting.map((runId) => waitForOutline(runId)));

  await ensureOpenSetStep({ goalId: input.goalId, userId: input.userId });

  return retryPlanConflicts(startLessonWork, { analytics, input, previous: preparation });
}
