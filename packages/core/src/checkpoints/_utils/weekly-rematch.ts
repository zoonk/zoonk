import "server-only";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { getFightWeek } from "../../plans/planner/weekly-trickster-plan";
import { lockSessionQueue } from "../../sessions/_utils/session-queue-lock";
import { type StudySessionRow } from "../../sessions/_utils/study-session-access";
import { type BlockPayload, readBlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type OwnedChallenge } from "./owned-challenge";

export function findLatestWeeklyBlock(session: StudySessionRow, planItemId: string) {
  return session.blocks.findLast(
    (block) => block.kind === "checkpoint" && readBlockPayload(block).planItemId === planItemId,
  );
}

function lostTrickster(block: { status: string }, payload: BlockPayload) {
  return block.status === "completed" &&
    payload.checkpoint?.weeklyActivity === "trickster" &&
    payload.milestoneReward?.bossWon === false &&
    payload.storyFacts?.opening.kind !== "done" &&
    !payload.settledBySkip &&
    !payload.checkpointAbandoned
    ? payload.checkpoint
    : null;
}

export function isWeeklyRematchOffered(
  block: NonNullable<ReturnType<typeof findLatestWeeklyBlock>>,
) {
  const payload = readBlockPayload(block);

  if (block.status === "completed") {
    return Boolean(lostTrickster(block, payload));
  }

  return (
    (block.status === "pending" || block.status === "active") &&
    payload.checkpoint?.weeklyActivity === "trickster" &&
    payload.checkpoint.rematch
  );
}

export async function admitWeeklyRematch(challenge: OwnedChallenge, day: StudySessionRow) {
  const { item, today, userId } = challenge;
  const week = getFightWeek({ scheduledFor: today });

  if (getFightWeek({ scheduledFor: day.localDate }) !== week || getFightWeek(item) !== week) {
    return null;
  }

  return writeLearnerChange({ lockPlanIds: [item.planId], userId }, async (tx) => {
    const session = await lockSessionQueue({ sessionId: day.id, tx });

    if (session?.userId !== userId || session.goal?.status !== "active") {
      return unchanged(null);
    }

    const previous = findLatestWeeklyBlock(session, item.id);

    if (!previous) {
      return unchanged(null);
    }

    const payload = readBlockPayload(previous);

    if (previous.status === "pending" || previous.status === "active") {
      return unchanged(previous);
    }

    const checkpoint = lostTrickster(previous, payload);

    if (!checkpoint) {
      return unchanged(null);
    }

    const current = await tx.planItem.findFirst({
      select: { scheduledFor: true },
      where: { id: item.id, planId: item.planId, status: "todo" },
    });

    if (!current || getFightWeek(current) !== week) {
      return unchanged(null);
    }

    const block = await tx.studySessionBlock.create({
      data: {
        estimatedMinutes: previous.estimatedMinutes,
        kind: "checkpoint",
        payload: toBlockPayload({
          checkpoint: { ...checkpoint, rematch: true },
          itemIds: payload.itemIds,
          planItemId: payload.planItemId,
          planItemKey: payload.planItemKey,
          skillIds: payload.skillIds,
          title: payload.title,
        }),
        position: (session.blocks.at(-1)?.position ?? -1) + 1,
        sessionId: session.id,
      },
    });

    await tx.studySession.update({
      data: { plannedMinutes: { increment: block.estimatedMinutes ?? 0 } },
      where: { id: session.id },
    });

    return block;
  });
}
