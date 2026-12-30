import "server-only";
import { type Goal, db } from "@zoonk/db";
import { loadLanguageStart } from "../../language/levels/current-language-level";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { isNextOutlinePending } from "../../lookahead/_utils/next-outline";
import { readOutlineRun } from "../../lookahead/outline-run";
import { readSkillCourses } from "../../lookahead/plan-outline-needs";
import { type OnboardingFirstLesson } from "../../view-models/onboarding/onboarding-contract";
import { LEARN_KINDS, isStandIn } from "../path/plan-item-rules";
import { parsePlanGraph } from "../path/plan-state";

type OpeningGoal = Pick<
  Goal,
  | "details"
  | "generationRunId"
  | "id"
  | "kind"
  | "openingSkill"
  | "planRevealedAt"
  | "primaryCourseId"
  | "targetLanguage"
  | "userId"
>;

/**
 * Whether the goal's first lesson is its plan's own, which has no skill of its own on the goal: a
 * language learner who starts past the first chapter. Internal: authorize the goal first.
 */
export async function opensOnPlanLesson(
  goal: Pick<Goal, "details" | "kind" | "openingSkill" | "targetLanguage" | "userId">,
): Promise<boolean> {
  return (
    goal.openingSkill === null &&
    goal.kind === "language" &&
    (await loadLanguageStart(goal)) === "A2"
  );
}

/** The goal's own run starts its outlines a little after it saves the plan. */
async function isAboutToOutline(goal: OpeningGoal, courseId: string | undefined): Promise<boolean> {
  if (!courseId || !goal.generationRunId) {
    return false;
  }

  const course = await db.query.courses.findFirst({
    columns: { outlineStatus: true },
    where: { id: courseId },
  });

  return (
    course?.outlineStatus !== "failed" &&
    readOutlineRun({ courseId, goalId: goal.id, lessonsAskedAt: null, runId: goal.generationRunId })
  );
}

/**
 * Whether a new plan still waits for the lesson it opens on: nobody knows yet which it is, since its
 * chapter is still being outlined, or the plan's own is being written. Screens read the plan and
 * lesson 1 apart, so one that hears of the plan first would offer it for a moment and take it back.
 * Until then no screen calls the plan ready; from then on they say how that lesson's writing goes.
 * False once nothing is outlining it, so the plan shows with its own way on.
 * Internal: authorize the goal first.
 */
export async function isFirstLessonComing({
  firstLesson,
  goal,
}: {
  firstLesson: OnboardingFirstLesson | null;
  goal: OpeningGoal;
}): Promise<boolean> {
  if (goal.planRevealedAt) {
    return false;
  }

  if (firstLesson) {
    return firstLesson.status === "writing" && opensOnPlanLesson(goal);
  }

  const plan = await readSavedPlan(goal.userId, goal.id);
  const first = plan?.items.find((item) => LEARN_KINDS.has(item.kind) && item.status === "todo");

  if (!plan || !first?.skillId || !isStandIn(first)) {
    return false;
  }

  const courses = readSkillCourses({
    graph: parsePlanGraph(plan.graph),
    primaryCourseId: goal.primaryCourseId,
  });

  const outlining = await isNextOutlinePending({
    courses,
    goal,
    lessonsAskedAt: plan.lessonsAskedAt,
    skillId: first.skillId,
  });

  return outlining || isAboutToOutline(goal, courses.get(first.skillId));
}
