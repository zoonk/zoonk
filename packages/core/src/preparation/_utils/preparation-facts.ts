import "server-only";
import { type Goal, type Plan, type Subscription, db } from "@zoonk/db";
import { findActiveSubscription } from "../../auth/subscription";
import { getExamPrepAccess } from "../../entitlements/limits";
import { loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { getSkillArea } from "../../plans/path/graph-areas";
import { type PlanGraph } from "../../plans/path/plan-state";
import { listWrittenPractice } from "../../plans/path/written-practice";
import { type PreparationTestKind } from "../preparation-math";
import { type PlanReader, loadMeasuredSkills } from "./load-measured-skills";
import { loadSkillImportance } from "./skill-importance";

type TestGoal = Pick<Goal, "kind">;

/** One the learner also asked for lessons on is still measured with the rest of its test, by writing. */
function listWrittenTestSkills(
  plan: Parameters<typeof listWrittenPractice>[0],
): PlanGraph["skills"] {
  const areas = new Set([...listWrittenPractice(plan)].map((skill) => getSkillArea(skill)));
  return plan.graph.skills.filter((skill) => skill.outcome && areas.has(getSkillArea(skill)));
}

async function loadGoalTestKind({
  goal,
  subscription,
  userId,
}: {
  goal: TestGoal | null;
  subscription?: Subscription | null;
  userId: string;
}): Promise<PreparationTestKind> {
  if (goal?.kind !== "exam") {
    return "weeklyChallenges";
  }

  const subscribed =
    subscription === undefined ? await findActiveSubscription(userId) : subscription;

  return getExamPrepAccess(subscribed ? "plus" : "free").includesMockExams
    ? "mockExams"
    : "fullReviews";
}

export type PreparationGoal = Pick<
  Goal,
  "details" | "examBlueprintId" | "id" | "kind" | "language" | "primaryCourseId" | "userId"
>;

async function loadGoalWithTest({
  goal: providedGoal,
  goalId,
  subscription,
  userId,
}: {
  goal?: PreparationGoal;
  goalId: string;
  subscription?: Subscription | null;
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

  const testKind = await loadGoalTestKind({ goal: goal ?? null, subscription, userId });

  return { goal: goal ?? null, testKind };
}

/** The plan, goal and weights a measure reads; a hand-in doesn't change them. */
export async function loadPreparationFacts({
  blueprint,
  goal,
  goalId,
  readPlan = loadGoalPlan,
  savedPlan,
  subscription,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  /** An already owned row to reuse; this doesn't authorize the read. */
  goal?: PreparationGoal;
  goalId: string;
  readPlan?: PlanReader;
  savedPlan?: Pick<Plan, "graph" | "settings"> | null;
  subscription?: Subscription | null;
  userId: string;
}) {
  const [{ graph, picks, plan, skills: measured, survivorOf }, { goal: measuredGoal, testKind }] =
    await Promise.all([
      loadMeasuredSkills({ goalId, readPlan, savedPlan }),
      loadGoalWithTest({ goal, goalId, subscription, userId }),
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

  const writtenIds = new Set(
    measuredGoal
      ? listWrittenTestSkills({ goal: measuredGoal, graph, settings: picks }).map((skill) =>
          survivorOf(skill.skillId),
        )
      : [],
  );

  return { goalId, measured, picks, plan, testKind, userId, weights, writtenIds };
}
