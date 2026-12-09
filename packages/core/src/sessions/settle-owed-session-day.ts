import "server-only";
import { type StudySessionBlock, type TransactionClient, prisma } from "@zoonk/db";
import { z } from "zod";
import { type FollowUp } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { awardMilestones } from "../milestones/award-milestones";
import { type BrainPowerReward, brainPowerRewardSchema } from "../milestones/milestone-reward";
import { openFinishDay } from "../sets/_utils/day-record";
import { settleBlockSets } from "../sets/_utils/settle-stop";
import { getBlockMilestoneAwards } from "./_utils/block-completion";
import { keepBlockStory } from "./_utils/completion-story";
import { type BlockPayload, readBlockPayload } from "./block-payload";
import { type MissionCompletionSource, settleMissions } from "./missions/settle-missions";

type OwedDay = Extract<FollowUp, { kind: "settleSessionDay" }>["input"];

/**
 * Settle the stop in the finishing transaction and record the work that saves its completion.
 */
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

  await settleBlockSets(tx, { blockIds: [block.id], timeZone });

  return oweFollowUps({ db: tx, followUps: [{ input, kind: "settleSessionDay" }], userId });
}

const savedRewardSchema = z.object({ fullMealReward: brainPowerRewardSchema });

async function awardSavedBlockMilestones({
  bonusReward,
  payload,
  userId,
}: {
  bonusReward: BrainPowerReward | null;
  payload: BlockPayload | null;
  userId: string;
}) {
  const reward = payload?.milestoneReward;
  const facts = payload?.storyFacts;

  if (reward || bonusReward || facts?.progress?.length || facts?.brainPower.after) {
    await awardMilestones({ ...getBlockMilestoneAwards({ bonusReward, payload, reward }), userId });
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
      startSnapshot: true,
    },
    where: { id: sessionId, userId },
  });

  if (!session) {
    return;
  }

  // The previous release may have paid its bonus before recording the crossed milestones.
  const bonusReward =
    savedRewardSchema.safeParse(session.startSnapshot).data?.fullMealReward ?? null;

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

  await awardSavedBlockMilestones({ bonusReward, payload, userId });

  if (block && payload?.storyFacts) {
    await keepBlockStory({ blockId: block.id, userId });
  }
}
