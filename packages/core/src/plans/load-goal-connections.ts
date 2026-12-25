import "server-only";
import { type Goal, db } from "@zoonk/db";
import { readSavedPlan } from "../learner/facts/saved-plan";
import {
  type GoalConnections,
  NO_CONNECTIONS,
  findGoalConnection,
  readGoalConnections,
} from "./goal-connections";

/** GET-only, after the goal's ownership is authorized: only a learn goal's plan holds them. */
export async function loadGoalConnections(
  goal: Pick<Goal, "id" | "kind" | "userId"> | null,
): Promise<GoalConnections> {
  if (!goal || goal.kind !== "learn") {
    return NO_CONNECTIONS;
  }

  const plan = await readSavedPlan(goal.userId, goal.id);
  return readGoalConnections(plan?.graph);
}

/**
 * Fresh, for a write or a question being asked: the sentence for one lesson in the goal's plan,
 * or null when the goal isn't narrow or the plan doesn't hold the lesson's skills.
 */
export async function findLessonConnection({
  goal,
  lessonId,
}: {
  goal: Pick<Goal, "id" | "kind">;
  lessonId: string;
}): Promise<string | null> {
  if (goal.kind !== "learn") {
    return null;
  }

  const [plan, skills] = await Promise.all([
    db.query.plans.findFirst({ columns: { graph: true }, where: { goalId: goal.id } }),
    db.query.lessonSkills.findMany({
      columns: { skillId: true },
      orderBy: { createdAt: "asc" },
      where: { lessonId },
    }),
  ]);

  return findGoalConnection({
    connections: readGoalConnections(plan?.graph),
    skillIds: skills.map((skill) => skill.skillId),
  });
}
