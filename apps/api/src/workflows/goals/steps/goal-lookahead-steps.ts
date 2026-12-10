import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { listSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import { endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import { listPlanOutlineNeeds } from "@zoonk/core/lookahead/plan-outline-needs";
import {
  type PlanGenerationManifest,
  createPlanGenerationManifest,
  readPlanOpeningToken,
} from "@zoonk/core/lookahead/speculative-lessons";
import { prisma } from "@zoonk/db";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

export async function readPlanOpeningTokenStep(goalId: string): Promise<string | null> {
  "use step";

  return readPlanOpeningToken(goalId);
}

export async function readPlanFirstSkillStep(goalId: string): Promise<string | null> {
  "use step";

  const first = await prisma.planItem.findFirst({
    orderBy: { position: "asc" },
    select: { skillId: true },
    where: { kind: "lesson", plan: { goalId }, status: "todo" },
  });

  return first?.skillId ?? null;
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
