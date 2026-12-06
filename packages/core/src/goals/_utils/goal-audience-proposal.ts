import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
import { type GoalAudienceChoice } from "@zoonk/db/enums";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import {
  AUDIENCE_SOURCE,
  getBuiltAudience,
  writeAudienceProposal,
} from "../../plans/_utils/audience-change";
import { toIsoDate } from "../../plans/planner/plan-calendar";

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
    await tx.planChange.updateMany({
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

    return null;
  }

  return writeAudienceProposal({
    audience,
    day: toIsoDate(getDateInTimeZone({ date: new Date(), timeZone: getAnswerTimeZone({ goal }) })),
    evidence: `verdict:${hash}`,
    goal,
    planId,
    tx,
  });
}
