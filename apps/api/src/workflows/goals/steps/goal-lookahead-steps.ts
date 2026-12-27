import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { listSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import { listGoalPreparation } from "@zoonk/core/lookahead/goal-preparation";
import { type GoalLearner, readGoalLearner } from "@zoonk/core/lookahead/learner-lookahead";
import { endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import { listPlanOutlineNeeds } from "@zoonk/core/lookahead/plan-outline-needs";
import {
  type PlanGenerationManifest,
  type PlanOpening,
  createPlanGenerationManifest,
  readPlanFirstLessonSkill,
  readPlanOpening,
} from "@zoonk/core/lookahead/speculative-lessons";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function readPlanOpeningStep(goalId: string): Promise<PlanOpening> {
  "use step";

  return readPlanOpening(goalId);
}

export async function readGoalLearnerStep(goalId: string): Promise<GoalLearner | null> {
  "use step";

  return readGoalLearner(goalId);
}

/** The topics the goal's learner is about to reach that no lesson teaches yet. */
export async function listStandInSkillsStep(goalId: string): Promise<string[]> {
  "use step";

  const learner = await readGoalLearner(goalId);

  if (!learner) {
    return [];
  }

  const { standInSkillIds } = await listGoalPreparation({ goalId, userId: learner.userId });
  return standInSkillIds;
}

export async function readPlanFirstSkillStep(goalId: string): Promise<string | null> {
  "use step";

  return readPlanFirstLessonSkill(goalId);
}

export async function createGoalGenerationManifestStep(input: {
  goalId: string;
  lessonIds: string[];
}): Promise<PlanStepOutcome<PlanGenerationManifest | null>> {
  "use step";

  return catchPlanConflict(() => createPlanGenerationManifest(input));
}

export async function listPlanOutlineNeedsStep(
  input: Parameters<typeof listPlanOutlineNeeds>[0],
): Promise<CourseOutlineNeed[]> {
  "use step";

  return listPlanOutlineNeeds(input);
}

export async function listSkillExtensionsStep(
  input: Parameters<typeof listSkillExtensions>[0],
): Promise<CourseOutlineNeed[]> {
  "use step";

  return listSkillExtensions(input);
}

export async function endLessonsAskStep(input: {
  askedAt: number;
  goalId: string;
  startedCourseIds: string[];
}): Promise<void> {
  "use step";

  await endLessonsAsk(input);
}
