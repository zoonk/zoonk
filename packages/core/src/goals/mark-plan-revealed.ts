import "server-only";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../cache/tags";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { type OwnedGoal, findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../onboarding-missions/onboarding-missions-view";
import {
  type OnboardingSettlement,
  settleOnboardingMissions,
} from "../onboarding-missions/settle-onboarding-missions";
import { parsePlanGraph } from "../plans/path/plan-state";
import { updateLearningProfile } from "../profile/update-learning-profile";
import { readPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { findActiveGoalId } from "./_utils/goal-view";
import { readGoalRebuildRequest, setGoalRebuildAudience } from "./goal-rebuild-follow-up";

/**
 * An instrument's goal asks only how much they play, which its plan already holds, and one picked on
 * a company's page is in the company's words.
 */
function saysSomethingNew({
  goal,
  graph,
}: {
  goal: { brandProblem: { title: string } | null; prompt: string | null };
  graph: ReturnType<typeof parsePlanGraph>;
}): boolean {
  return !graph.courseOutline?.instrument && goal.prompt !== goal.brandProblem?.title;
}

export type PlanRevealedResult =
  | { onboardingMissions: OnboardingMissionsView | null; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * A plan is revealed once it's ready and no decision it needs is still open. The write checks
 * again that it's built, since a rebuild can start in between.
 */
async function canReveal(owned: Extract<OwnedGoal, { status: "ready" }>): Promise<boolean> {
  const read = await readPathOnboarding({ owned });

  return (
    read.status === "ready" &&
    read.onboarding.planReadiness.ready &&
    read.onboarding.required.length === 0
  );
}

/**
 * Keeps the first time, and only for a plan the learner can see. Today reads the goal again, so it
 * stops answering `preparing`. The goal whose plan the learner starts becomes the one they study,
 * so the step it opens and Today are its.
 */
export async function markPlanRevealed(goalId: string): Promise<PlanRevealedResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return { status: owned.status };
  }

  let finished: OnboardingSettlement["finished"] = [];
  const revealed = owned.goal.planRevealedAt !== null;

  if (!revealed && !(await canReveal(owned))) {
    return {
      onboardingMissions: await loadOnboardingMissionsView({ goalId, userId: owned.userId }),
      status: "ready",
    };
  }

  if (!revealed) {
    const plan = await db.query.plans.findFirst({ columns: { id: true }, where: { goalId } });

    finished = await writeLearnerChange(
      { lockPlanIds: plan ? [plan.id] : [], userId: owned.userId },
      async (tx) => {
        const goal = await tx.query.goals.findFirst({
          where: { id: goalId, planRevealedAt: { isNull: true }, userId: owned.userId },
          with: {
            brandProblem: { columns: { title: true } },
            plan: { columns: { buildFailedAt: true, graph: true, id: true } },
          },
        });

        const graph = parsePlanGraph(goal?.plan?.graph);
        const built = goal?.plan && !goal.plan.buildFailedAt && graph.skills.length > 0;

        if (!goal || !built) {
          return unchanged([]);
        }

        foundRow(
          await tx
            .update(tables.goals)
            .set({ planRevealedAt: new Date() })
            .where(eq(tables.goals.id, goalId))
            .returning({ id: tables.goals.id }),
        );

        // Every onboarding answer is in by the reveal: what they say about the learner is remembered.
        if (saysSomethingNew({ goal, graph })) {
          await oweFollowUps({
            db: tx,
            followUps: [{ input: { goalId }, kind: "rememberOnboarding" }],
            userId: owned.userId,
          });
        }

        if (
          !goal.audienceChoice &&
          goal.audienceEvidenceHash &&
          goal.audienceJudgedPractitioner !== null &&
          goal.plan
        ) {
          const owed = await readGoalRebuildRequest({ db: tx, goal });
          const audience = owed?.audience;

          const judged = goal.audienceJudgedPractitioner ? "practitioner" : "general";

          // The learner now sees the plan, so its lessons stay: a rebuild for the judged reader
          // that hasn't landed yet is dropped.
          if (owed && audience && audience === judged) {
            await setGoalRebuildAudience({ db: tx, goal });
          }
        }

        const settled = await settleOnboardingMissions(tx, { userId: owned.userId });
        return settled.finished;
      },
    );

    revalidateCacheTags([getGoalsCacheTag(owned.userId)]);
  }

  if (
    (await findActiveGoalId(owned.userId, undefined, undefined, owned.goal.organizationId)) !==
    goalId
  ) {
    await updateLearningProfile({ activeGoalId: goalId });
  }

  return {
    onboardingMissions: await loadOnboardingMissionsView({
      finished,
      goalId,
      userId: owned.userId,
    }),
    status: "ready",
  };
}
