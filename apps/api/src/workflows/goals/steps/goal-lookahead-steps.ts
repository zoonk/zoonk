import { type CourseOutlineNeed } from "@zoonk/core/library/curriculum/curriculum-scope";
import { listSkillExtensions } from "@zoonk/core/library/curriculum/skill-extensions";
import { type LearnerLookahead, getGoalLookahead } from "@zoonk/core/lookahead/learner-lookahead";
import { endLessonsAsk } from "@zoonk/core/lookahead/lessons-ask";
import {
  listPlanOutlineNeeds,
  listPlanSkillIdsWithin,
  listSoonStandInCourseIds,
} from "@zoonk/core/lookahead/plan-outline-needs";
import {
  type PlanGenerationManifest,
  createPlanGenerationManifest,
  loadPlanLessons,
  pickPlanStartToWrite,
  pickSpeculativeLessons,
  readPlanOpeningToken,
} from "@zoonk/core/lookahead/speculative-lessons";
import { prisma } from "@zoonk/db";
import { catchPlanConflict } from "../../_shared/plan-conflict-outcome";
import { type PlanStepOutcome } from "../../_shared/plan-conflict-retry";

type OwnLevel = Parameters<typeof pickSpeculativeLessons>[0]["ownLevel"];

const OPENING_LESSONS = 4;

/** `null` is a stand-in for a skill whose band isn't outlined yet. */
export async function readPlanOpeningStep(goalId: string): Promise<(string | null)[]> {
  "use step";

  const opening = await loadPlanLessons(goalId);

  return opening.slice(0, OPENING_LESSONS).map((item) => item.lessonId);
}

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

export async function pickPlanStartToWriteStep(goalId: string): Promise<string | null> {
  "use step";

  return pickPlanStartToWrite(goalId);
}

export async function pickSpeculativeLessonsStep(input: {
  count: number;
  goalId: string;
  ownLevel: OwnLevel;
}): Promise<string[][]> {
  "use step";

  return pickSpeculativeLessons(input);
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

export async function listSoonStandInCourseIdsStep(input: {
  days: number;
  goalId: string;
}): Promise<string[]> {
  "use step";

  return listSoonStandInCourseIds(input);
}

export async function readGoalLookaheadStep(goalId: string): Promise<LearnerLookahead> {
  "use step";

  return getGoalLookahead(goalId);
}

export async function listPlanSkillIdsWithinStep(input: {
  days: number;
  goalId: string;
}): Promise<string[]> {
  "use step";

  return listPlanSkillIdsWithin(input);
}
