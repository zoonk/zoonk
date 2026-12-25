import "server-only";
import { type TransactionClient, foundRow } from "@zoonk/db";
import { type AudienceOpening } from "../../library/curriculum/opening-graph";
import {
  type GoalRebuildFollowUp,
  getAudienceRebuildTarget,
  recordGoalRebuildSaved,
} from "../goal-rebuild-follow-up";
import { findAudienceGoal, readAudienceInputs } from "./goal-audience-evidence";

async function verifyAudienceReplacement({
  goalId,
  opening,
  tx,
}: {
  goalId: string;
  opening: AudienceOpening;
  tx: TransactionClient;
}): Promise<void> {
  const [goal, lesson] = await Promise.all([
    tx.query.goals.findFirst({ where: { id: goalId } }).then(foundRow),
    tx.query.lessons.findFirst({
      where: { contentStatus: "completed", id: opening.lessonId, setAsideAt: { isNull: true } },
    }),
  ]);

  if (!lesson) {
    throw new Error("The replacement opening lesson is unavailable.");
  }

  if (goal.audienceChoice === opening.audience) {
    return;
  }

  const current = await findAudienceGoal(tx, goalId);

  if (
    !current ||
    goal.audienceChoice ||
    goal.planRevealedAt ||
    goal.audienceJudgedPractitioner === null
  ) {
    throw new Error("The audience verdict no longer applies to this curriculum.");
  }

  const audience = current.audienceJudgedPractitioner ? "practitioner" : "general";
  const { hash } = await readAudienceInputs({ goal: current, tx });

  if (!hash || hash !== current.audienceEvidenceHash || audience !== opening.audience) {
    throw new Error("The goal's background changed while its replacement was prepared.");
  }
}

export async function verifyGoalRebuild({
  followUp,
  goalId,
  opening,
  tx,
}: {
  followUp?: GoalRebuildFollowUp;
  goalId: string;
  opening?: AudienceOpening;
  tx: TransactionClient;
}): Promise<void> {
  if (!followUp) {
    if (opening) {
      throw new Error("An audience replacement needs a curriculum rebuild request.");
    }

    return;
  }

  const owed = await tx.query.followUps.findFirst({
    where: { id: followUp.id, key: goalId, kind: "rebuildGoalCurriculum" },
  });

  if (!owed || owed.revision !== followUp.revision || owed.failedAt) {
    throw new Error(
      opening
        ? "A newer audience request replaced this curriculum rebuild."
        : "A newer content-country change replaced this curriculum rebuild.",
    );
  }

  if (!opening) {
    return;
  }

  if (getAudienceRebuildTarget(owed.input) !== opening.audience) {
    throw new Error("The curriculum rebuild no longer requests this audience.");
  }

  await verifyAudienceReplacement({ goalId, opening, tx });
  await recordGoalRebuildSaved({ audience: opening.audience, db: tx, followUp, goalId });
}
