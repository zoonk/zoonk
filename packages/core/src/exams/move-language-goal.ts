import "server-only";
import { randomUUID } from "node:crypto";
import { type Goal, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { trackOnboardingProgress } from "../analytics/track-onboarding-progress";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../cache/tags";
import { getCardPlace } from "../goals/_utils/card-goal";
import { insertGoalWithPlan } from "../goals/_utils/create-goal-records";
import { loadGoalViews } from "../goals/_utils/goal-view";
import { setActiveGoal } from "../goals/_utils/set-active-goal";
import { type GoalView } from "../goals/goal-contract";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { settleOnboardingMissions } from "../onboarding-missions/settle-onboarding-missions";
import { toIsoDate } from "../plans/path/plan-date";
import { getSession } from "../users/get-session";
import { detectLanguageExam } from "./language-exam";

export type MoveLanguageGoalResult =
  | { goal: GoalView; status: "alreadyMoved" | "moved" }
  | { status: "noExam" | "notFound" | "unauthorized" };

type MoveOutcome =
  | { goalId: string; status: "alreadyMoved" | "moved" }
  | { status: "noExam" | "notFound" };

async function replaceWithExamGoal({
  examName,
  goal,
  targetLanguage,
  tx,
}: {
  examName: string;
  goal: Goal;
  targetLanguage: string;
  tx: TransactionClient;
}): Promise<string> {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const id = randomUUID();

  foundRow(
    await tx
      .update(tables.goals)
      .set({ status: "archived" })
      .where(eq(tables.goals.id, goal.id))
      .returning({ id: tables.goals.id }),
  );

  await insertGoalWithPlan(tx, {
    card: getCardPlace(goal),
    draft: {
      details: { ...details, examTarget: "score" },
      kind: "exam",
      language: goal.language,
      prompt: goal.prompt,
      targetDate: goal.targetDate ? toIsoDate(goal.targetDate) : undefined,
      targetLanguage,
      title: examName,
    },
    examName,
    id,
    input: { timeZone: goal.timezone ?? undefined },
    organizationId: goal.organizationId,
    replacesGoal: goal,
    testedLanguage: null,
    userId: goal.userId,
  });

  await setActiveGoal(tx, {
    activeGoalId: id,
    organizationId: goal.organizationId,
    userId: goal.userId,
  });

  await settleOnboardingMissions(tx, { userId: goal.userId });
  return id;
}

/**
 * One learner write, so a failure partway leaves the language goal active, and a request sent
 * again gets the exam goal the first one made (`alreadyMoved`), even after the learner archived it
 * and resumed the language goal.
 */
export async function moveLanguageGoalToExam(goalId: string): Promise<MoveLanguageGoalResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const outcome = await writeLearnerChange<MoveOutcome>(
    { planInputs: true, userId },
    async (tx) => {
      const goal = await tx.query.goals.findFirst({ where: { id: goalId, userId } });

      if (!goal) {
        return unchanged({ status: "notFound" });
      }

      const replacement = await tx.query.goals.findFirst({
        columns: { id: true },
        where: { kind: "exam", replacesGoalId: goal.id },
      });

      if (replacement) {
        return unchanged({ goalId: replacement.id, status: "alreadyMoved" });
      }

      if (goal.status !== "active") {
        return unchanged({ status: "notFound" });
      }

      const details = isJsonObject(goal.details) ? goal.details : {};
      const reason = typeof details.reason === "string" ? details.reason : "";
      const examName = goal.kind === "language" ? detectLanguageExam(reason) : null;

      const { targetLanguage } = goal;

      if (!examName || !targetLanguage) {
        return unchanged({ status: "noExam" });
      }

      const replacementId = await replaceWithExamGoal({ examName, goal, targetLanguage, tx });
      return { goalId: replacementId, status: "moved" };
    },
  );

  if (!("goalId" in outcome)) {
    return outcome;
  }

  if (outcome.status === "moved") {
    revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);
  }

  const [exam, profile] = await Promise.all([
    db.query.goals.findFirst({ where: { id: outcome.goalId } }).then(foundRow),
    db.query.userLearningProfiles.findFirst({ columns: { activeGoalId: true }, where: { userId } }),
  ]);

  const [goal] = await loadGoalViews({
    activeGoalId: profile?.activeGoalId ?? null,
    goals: [exam],
  });

  if (outcome.status === "moved") {
    trackOnboardingProgress({
      at: exam.createdAt.getTime(),
      goalId: exam.id,
      stage: "goal_created",
    });
  }

  return goal ? { goal, status: outcome.status } : { status: "notFound" };
}
