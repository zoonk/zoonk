import "server-only";
import { type Goal, type Plan, db } from "@zoonk/db";
import { getExamPrepAccess as getTierExamPrep } from "../../entitlements/limits";
import { loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { findGoalPlus } from "../../lookahead/learner-lookahead";
import { getExamPrepAccess } from "../../sessions/_utils/exam-access";
import { type PreparationTestKind } from "../preparation-math";
import { type PlanReader, loadMeasuredSkills } from "./load-measured-skills";
import { loadSkillImportance } from "./skill-importance";

export type GoalTest = { kind: PreparationTestKind; mocksOnly: boolean };

type TestGoal = Pick<Goal, "kind">;

async function loadGoalTest({
  goal,
  goalId,
  hasPlus,
  userId,
}: {
  goal: TestGoal | null;
  goalId: string;
  hasPlus?: boolean;
  userId: string;
}): Promise<GoalTest> {
  if (goal?.kind !== "exam") {
    return { kind: "weeklyChallenges", mocksOnly: false };
  }

  const subscribed = hasPlus ?? (await findGoalPlus(userId, goalId)) !== null;

  const access = getExamPrepAccess({
    examPrep: getTierExamPrep(subscribed ? "plus" : "free"),
    goal,
  });

  if (access.includesMockExams) {
    return { kind: "mockExams", mocksOnly: true };
  }

  return { kind: "fullReviews", mocksOnly: false };
}

export type PreparationGoal = Pick<
  Goal,
  "details" | "examBlueprintId" | "id" | "kind" | "language" | "primaryCourseId" | "userId"
>;

async function loadGoalWithTest({
  goal: providedGoal,
  goalId,
  hasPlus,
  userId,
}: {
  goal?: PreparationGoal;
  goalId: string;
  hasPlus?: boolean;
  userId: string;
}) {
  const goal =
    providedGoal ??
    (await db.query.goals.findFirst({
      columns: {
        details: true,
        examBlueprintId: true,
        id: true,
        kind: true,
        language: true,
        primaryCourseId: true,
        userId: true,
      },
      where: { id: goalId },
    }));

  const test = await loadGoalTest({ goal: goal ?? null, goalId, hasPlus, userId });

  return { goal: goal ?? null, test };
}

/** The plan, goal and weights a measure reads; a hand-in doesn't change them. */
export async function loadPreparationFacts({
  blueprint,
  goal,
  goalId,
  readPlan = loadGoalPlan,
  hasPlus,
  savedPlan,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  /** An already owned row to reuse; this doesn't authorize the read. */
  goal?: PreparationGoal;
  goalId: string;
  readPlan?: PlanReader;
  savedPlan?: Pick<Plan, "graph" | "settings"> | null;
  hasPlus?: boolean;
  userId: string;
}) {
  const [{ graph, picks, plan, skills: measured, survivorOf }, { goal: measuredGoal, test }] =
    await Promise.all([
      loadMeasuredSkills({ goalId, readPlan, savedPlan }),
      loadGoalWithTest({ goal, goalId, hasPlus, userId }),
    ]);

  // Read alongside the first measure's evidence, then reused by later ones.
  const weights = loadSkillImportance({
    blueprint,
    goal: measuredGoal,
    graph,
    picks,
    skills: measured,
    survivorOf,
  });

  return { goalId, measured, picks, plan, test, userId, weights };
}

/** The learner's memory, answers and tests, read fresh for each measure. */
