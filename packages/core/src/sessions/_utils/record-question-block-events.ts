import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { loadMilestoneCounts } from "../../milestones/award-milestones";
import { grantGlasses } from "../../milestones/grant-glasses";
import { getEarnedGlasses } from "../../milestones/milestone-rules";
import { recordLearningEvent } from "../../stats/record-learning-event";
import { getBlockEvents } from "./block-events";
import { type PreparedBlock, type SettleInput } from "./prepare-question-block";
import { type SessionAnswer } from "./session-answers";

export async function recordQuestionBlockEvents(
  tx: TransactionClient,
  {
    block,
    brainPower,
    completedAt,
    own,
    payload,
    points,
    seconds,
    session,
    timeZone,
    userId,
  }: SettleInput & {
    brainPower: number;
    completedAt: Date;
    own: SessionAnswer[];
    payload: PreparedBlock["payload"];
    points: number[];
    seconds: number;
  },
) {
  const events = getBlockEvents({ answers: own, block, brainPower, payload, points, seconds });

  const tracksGlasses = payload.checkpoint !== null || payload.capsules.length > 0;

  const earlierGlasses = tracksGlasses
    ? getEarnedGlasses(await loadMilestoneCounts(userId, tx))
    : [];

  await Promise.all(
    events.map((event) =>
      recordLearningEvent(tx, {
        ...event,
        endedAt: completedAt,
        goalId: session.goalId,
        startedAt: block.startedAt ?? completedAt,
        timeZone,
        userId,
      }),
    ),
  );

  const counted = tracksGlasses
    ? getEarnedGlasses(await loadMilestoneCounts(userId, tx))
        .filter((award) => !earlierGlasses.some(({ key }) => key === award.key))
        .map(({ key }) => key)
    : [];

  const writing =
    block.kind === "produce" && session.goal?.kind === "exam"
      ? await grantGlasses(tx, { glasses: "halfMoon", userId })
      : null;

  return [
    ...counted,
    ...(writing ? [writing] : []),
    ...(own.some((answer) => answer.earnedFlipUp) ? ["flipUp"] : []),
  ];
}
