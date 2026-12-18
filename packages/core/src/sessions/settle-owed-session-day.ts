import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { type FollowUp } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { getActivityDay } from "../learner/_utils/activity-day";
import { awardMilestones } from "../milestones/award-milestones";
import { openFinishDay } from "../stops/_utils/day-record";
import { getBlockMilestoneAwards } from "./_utils/block-completion";
import { keepBlockStory } from "./_utils/completion-story";
import { type BlockPayload, readBlockPayload } from "./block-payload";
import { type MissionCompletionSource, settleMissions } from "./missions/settle-missions";

type OwedDay = Extract<FollowUp, { kind: "settleSessionDay" }>["input"];

async function keepFinishedDay(
  tx: TransactionClient,
  { blockId, timeZone }: { blockId: string; timeZone: string },
): Promise<void> {
  const block = await tx.studySessionBlock.findUnique({
    select: {
      completedAt: true,
      session: { select: { goal: { select: { timezone: true } } } },
      status: true,
    },
    where: { id: blockId },
  });

  if (block?.status === "completed" && block.completedAt) {
    const finishedOn = getActivityDay({
      finishedAt: block.completedAt,
      goal: block.session.goal,
      timeZone,
    });

    await tx.studySessionBlock.update({ data: { finishedOn }, where: { id: blockId } });
  }
}

/** Call in the transaction that ended a block: records the work that saves its completion. */
export async function oweBlockCompletion(
  tx: TransactionClient,
  {
    block,
    rewardMissions,
    source,
    timeZone,
    userId,
  }: {
    block: Pick<StudySessionBlock, "id" | "sessionId">;
    rewardMissions?: boolean;
    /** The activity that finished the block, as its own settlement names it. */
    source?: MissionCompletionSource;
    timeZone: string;
    userId: string;
  },
): Promise<void> {
  const input: OwedDay = {
    blockId: block.id,
    rewardMissions,
    sessionId: block.sessionId,
    source,
    timeZone,
  };

  await keepFinishedDay(tx, { blockId: block.id, timeZone });

  return oweFollowUps({ db: tx, followUps: [{ input, kind: "settleSessionDay" }], userId });
}

async function awardSavedBlockMilestones({
  payload,
  userId,
}: {
  payload: BlockPayload | null;
  userId: string;
}) {
  const reward = payload?.milestoneReward;
  const facts = payload?.storyFacts;

  if (reward || facts?.progress?.length || facts?.brainPower.after) {
    await awardMilestones({ ...getBlockMilestoneAwards({ payload, reward }), userId });
  }
}

/** Recovery for a finish that committed before its request saved the story. */
export async function settleOwedSessionDay(owed: OwedDay & { userId: string }): Promise<void> {
  const { blockId, sessionId, userId } = owed;

  const session = await prisma.studySession.findFirst({
    select: {
      ...(blockId && {
        blocks: { select: { id: true, payload: true, status: true }, where: { id: blockId } },
      }),
    },
    where: { id: sessionId, userId },
  });

  if (!session) {
    return;
  }

  const block = blockId ? session.blocks[0] : null;
  const payload = block ? readBlockPayload(block) : null;

  if (block?.status === "completed" && owed.rewardMissions !== false) {
    const finishDayId = (await openFinishDay({ blockId: block.id, userId })) ?? sessionId;

    await settleMissions({
      blockId: block.id,
      sessionId: finishDayId,
      source: owed.source,
      trackAnalytics: false,
      userId,
    });
  }

  await awardSavedBlockMilestones({ payload, userId });

  if (block && payload?.storyFacts) {
    await keepBlockStory({ blockId: block.id, userId });
  }
}
