import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { loadMilestoneCounts } from "../../milestones/award-milestones";
import { grantGlasses } from "../../milestones/grant-glasses";
import { getEarnedGlasses } from "../../milestones/milestone-rules";
import { type ProgressLock, creditActivity } from "../../stats/credit-activity";
import { type BlockEvent, getBlockEvents } from "./block-events";
import { type PreparedBlock, type SettleInput } from "./prepare-question-block";
import { type SessionAnswer } from "./session-answers";

/** Credits a settled question block through its ledger rows and returns the glasses they earned. */
export async function creditQuestionBlock(
  tx: TransactionClient,
  {
    block,
    brainPower,
    lock,
    own,
    payload,
    points,
    seconds,
    session,
    timeZone,
    userId,
  }: SettleInput & {
    brainPower: number;
    lock: ProgressLock;
    own: SessionAnswer[];
    payload: PreparedBlock["payload"];
    points: number[];
    seconds: number;
  },
) {
  const [first, ...rest] = getBlockEvents({
    answers: own,
    block,
    brainPower,
    payload,
    points,
    seconds,
  });

  const toRow = (event: BlockEvent) => ({
    ...event,
    goalId: session.goalId,
    startedAt: block.startedAt ?? lock.completedAt,
  });

  const tracksGlasses = payload.checkpoint !== null || payload.capsules.length > 0;

  const before = tracksGlasses ? await loadMilestoneCounts(userId, tx) : null;

  const credit = await creditActivity(tx, {
    lock,
    rows: [toRow(first), ...rest.map((event) => toRow(event))],
    timeZone,
    userId,
  });

  const after = before ? await loadMilestoneCounts(userId, tx) : null;

  // Both reads see the day this credit studied, so only what its ledger rows add counts here.
  const earlier =
    before && after ? getEarnedGlasses({ ...before, daysStudied: after.daysStudied }) : [];

  const counted = after
    ? getEarnedGlasses(after)
        .filter((award) => !earlier.some(({ key }) => key === award.key))
        .map(({ key }) => key)
    : [];

  const writing =
    block.kind === "produce" && session.goal?.kind === "exam"
      ? await grantGlasses(tx, { glasses: "halfMoon", userId })
      : null;

  return {
    credit,
    glasses: [
      ...counted,
      ...(writing ? [writing] : []),
      ...(own.some((answer) => answer.earnedFlipUp) ? ["flipUp"] : []),
    ],
  };
}
