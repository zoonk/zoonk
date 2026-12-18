import "server-only";
import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import { type LessonLens, generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { prisma } from "@zoonk/db";
import { loadGoalLens } from "../../profile/lens/load-goal-lens";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import { getLessonSpecModels } from "./curriculum-scope";
import { type PlannedPicture, listPlannedPictures } from "./lesson-pictures";
import { type LessonSpecInputs, loadLessonSpecInputs } from "./lesson-spec-inputs";
import { type saveLessonSpecs } from "./save-lesson-specs";

export type LessonSpecOutcome = "missing" | "ready" | "waiting";

export type SpecInput = {
  analytics?: ContentAnalytics;
  lessonId: string;
  /** The goal whose plan asked for this lesson: its learner's lens shapes the first write. */
  planGoalId?: string;
  wait?: CallWait;
  workflowRunId: string;
};

export type SpecAnalytics = ReturnType<typeof toContentAnalytics>;

export type PlannedLessonSpecs = {
  analytics: SpecAnalytics;
  homeChapterId: LessonSpecInputs["homeChapterId"];
  lessonId: string;
  pictures: PlannedPicture[];
  provenance: Parameters<typeof saveLessonSpecs>[0]["provenance"];
  scope: LessonSpecInputs["scope"];
  specs: LessonSpec[];
  workflowRunId: string;
};

export type PlanResult =
  | { status: LessonSpecOutcome }
  | ({ status: "planned" } & PlannedLessonSpecs);

/**
 * The lead form and world the goal's learner asked for, from their own sayings only: a form or
 * world nobody said leaves the lesson to its subject's defaults. A shared lesson takes only the
 * form choices: its world is free text from one learner's words, which never goes into what other
 * learners read.
 */
async function loadPlanLens({
  goalId,
  shared,
}: {
  goalId: string | undefined;
  shared: boolean;
}): Promise<LessonLens | null> {
  const goal = goalId
    ? await prisma.goal.findUnique({ select: { userId: true }, where: { id: goalId } })
    : null;

  if (!goalId || !goal) {
    return null;
  }

  const lens = await loadGoalLens({ goalId, userId: goal.userId });
  const lead = lens.forms.find((form) => form.stance === "lead")?.value;
  const excluded = lens.forms.filter((form) => form.stance === "exclude").map((form) => form.value);
  const world = shared ? undefined : lens.world[0]?.value;

  return lead || excluded.length > 0 || world
    ? {
        ...(lead ? { lead } : {}),
        ...(excluded.length > 0 ? { excluded } : {}),
        ...(world ? { world } : {}),
      }
    : null;
}

export async function planLesson({
  analytics,
  lessonId,
  planGoalId,
  wait = "soon",
  workflowRunId,
}: SpecInput): Promise<PlanResult> {
  const inputs = await loadLessonSpecInputs(lessonId);

  if (!inputs) {
    return { status: "missing" };
  }

  const lens = await loadPlanLens({ goalId: planGoalId, shared: inputs.scope.ownerId === null });

  const context = toContentAnalytics({ analytics, scope: inputs.scope, workflowRunId });

  const { data, provenance } = await generateLessonSpec({
    ...inputs.prompt,
    analytics: context,
    lens,
    ...getLessonSpecModels(inputs.scope),
    serviceTier: chooseServiceTier({ wait }),
  });

  return {
    analytics: context,
    homeChapterId: inputs.homeChapterId,
    lessonId,
    pictures: listPlannedPictures({ specs: data.lessons }),
    provenance,
    scope: inputs.scope,
    specs: data.lessons,
    status: "planned",
    workflowRunId,
  };
}
