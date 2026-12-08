import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { getStartOfLocalDay } from "../../learner/_utils/local-time";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import {
  AUDIENCE_SOURCE,
  getBuiltAudience,
  writeAudienceProposal,
} from "../../plans/_utils/audience-change";
import { addDays, toIsoDate } from "../../plans/planner/plan-calendar";
import { getAudienceVerdictKey } from "./goal-audience-evidence";

export function retireInferredAudienceProposals({
  planId,
  tx,
}: {
  planId: string;
  tx: TransactionClient;
}) {
  return tx.planChange.updateMany({
    data: { status: "replaced" },
    where: {
      AND: [
        { payload: { equals: AUDIENCE_SOURCE, path: ["source"] } },
        { payload: { path: ["audienceEvidence"], string_starts_with: "verdict:" } },
      ],
      planId,
      status: "proposed",
    },
  });
}

export async function writeRevealedAudienceProposal({
  audience,
  goal,
  hash,
  planId,
  tx,
}: {
  audience: GoalAudienceChoice;
  goal: Goal;
  hash: string;
  planId: string;
  tx: TransactionClient;
}) {
  if (getBuiltAudience(goal) === audience) {
    await retireInferredAudienceProposals({ planId, tx });
    return null;
  }

  const timeZone = getAnswerTimeZone({ goal });
  const day = getDateInTimeZone({ date: new Date(), timeZone });

  return writeAudienceProposal({
    audience,
    day: toIsoDate(day),
    evidence: getAudienceVerdictKey({ goalId: goal.id, hash }),
    goal,
    onDayTaken: async () => {
      const offerAt = getStartOfLocalDay({ localDate: addDays(day, 1), timeZone }).toISOString();

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { goalId: goal.id, offerAt }, kind: "judgeGoalAudience" }],
        userId: goal.userId,
      });
    },
    planId,
    tx,
  });
}
