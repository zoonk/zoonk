import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { findAudienceGoal } from "../../goals/_utils/goal-audience-evidence";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { getBuiltAudience, writeAudienceProposal } from "../../plans/_utils/audience-change";
import { toIsoDate } from "../../plans/planner/plan-calendar";
import { type ClosedLivingPlanWindow } from "./living-plan-window";

const DEEPER_SCREENS = 2;

type WindowGoal = Pick<
  Goal,
  | "audience"
  | "audienceChoice"
  | "createdAt"
  | "id"
  | "planRevealedAt"
  | "subjectIsDiscipline"
  | "timezone"
  | "userId"
> & { plan: { id: string } | null };

async function askedDeeper({
  goal,
  since,
  tx,
}: {
  goal: WindowGoal;
  since: Date;
  tx: TransactionClient;
}): Promise<boolean> {
  const screens = await tx.lessonQuestion.groupBy({
    by: ["libraryStepId"],
    orderBy: { libraryStepId: "asc" },
    take: DEEPER_SCREENS,
    where: {
      createdAt: { gte: since },
      goalId: goal.id,
      libraryStepId: { not: null },
      suggestion: "deeper",
      thread: { userId: goal.userId },
    },
  });

  return screens.length >= DEEPER_SCREENS;
}

function getWindowDay({ goal, window }: { goal: WindowGoal; window: ClosedLivingPlanWindow }) {
  return (
    window.sessionDay ??
    toIsoDate(
      getDateInTimeZone({ date: new Date(window.at), timeZone: getAnswerTimeZone({ goal }) }),
    )
  );
}

/**
 * A window that just closed can say the lessons are written for the wrong reader: a hard first
 * window on lessons for someone in the field, or an easy one on lessons for a newcomer in which
 * they asked to go deeper on two screens. Either is offered, never applied, once per goal.
 */
export async function offerAudienceFromWindow({
  before,
  goal,
  tx,
  window,
}: {
  before: ClosedLivingPlanWindow | null;
  goal: WindowGoal;
  tx: TransactionClient;
  window: ClosedLivingPlanWindow;
}): Promise<{ changeId: string } | null> {
  if (!goal.plan || !goal.planRevealedAt || !(await findAudienceGoal(tx, goal.id))) {
    return null;
  }

  const built = getBuiltAudience(goal);
  const day = getWindowDay({ goal, window });
  const offer = { day, goal, planId: goal.plan.id, tx };

  if (window.result === "hard" && built === "practitioner" && before === null) {
    return writeAudienceProposal({ ...offer, audience: "general", evidence: "hardWindow" });
  }

  if (window.result !== "easy" || built !== "general" || goal.subjectIsDiscipline === false) {
    return null;
  }

  const since = before ? new Date(before.at) : goal.createdAt;

  return (await askedDeeper({ goal, since, tx }))
    ? writeAudienceProposal({ ...offer, audience: "practitioner", evidence: "goDeeper" })
    : null;
}
