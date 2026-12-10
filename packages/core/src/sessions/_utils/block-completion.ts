import "server-only";
import { type StudySessionBlock } from "@zoonk/db";
import { loadUnshownCertificates } from "../../certificates/_utils/unshown-certificates";
import { awardMilestones } from "../../milestones/award-milestones";
import { loadCeremony } from "../../milestones/load-ceremony";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import { getTrapHunterBadge } from "../../milestones/milestone-rules";
import { loadBlockGoalNext } from "../../sets/_utils/block-goal-next";
import { openFinishDay } from "../../sets/_utils/day-record";
import { getNextHold } from "../../sets/_utils/next-hold";
import { type ProgressChange } from "../../stats/credit-activity";
import { type BlockPayload } from "../block-payload";
import { isTricksterDuel } from "../brain-power";
import { type StudyBlockCompletion } from "../completion-contract";
import { type MissionCompletionSource, settleMissions } from "../missions/settle-missions";
import { NOTHING_REACHED, getReached } from "../reached";
import { basicStory, doneBeat } from "../story-facts";
import { keepBlockStory, withLiveAwards } from "./completion-story";

type BlockResult = Pick<
  StudyBlockCompletion,
  | "brainPower"
  | "capsulesOpened"
  | "checkpoint"
  | "correct"
  | "finishedChapter"
  | "netScore"
  | "testOutOffer"
  | "topHyperdrive"
  | "total"
>;

type MilestoneReward = NonNullable<BlockPayload["milestoneReward"]>;

export function getBlockMilestoneAwards({
  bonusReward,
  payload,
  reward,
}: {
  bonusReward: BrainPowerReward | null;
  payload: BlockPayload | null;
  reward?: MilestoneReward | null;
}): Omit<Parameters<typeof awardMilestones>[0], "userId"> {
  const planItemId = payload?.planItemId;
  const story = payload?.storyFacts;

  return {
    badges:
      reward?.bossWon &&
      planItemId &&
      !(story?.opening.kind === "duelOutcome" && story.opening.badgeId)
        ? [getTrapHunterBadge(planItemId)]
        : [],
    brainPower: reward?.brainPower ?? story?.brainPower ?? null,
    brainPowerRewards: [
      ...(story?.progress ?? []).map(({ brainPower }) => brainPower),
      ...(bonusReward ? [bonusReward] : []),
    ],
  };
}

/** Retries replay missions without celebrating the same answer rewards again. */
export async function completeBlockMoment({
  block,
  brainPowerBefore,
  energy,
  payload,
  result,
  seconds = null,
  sessionId,
  source,
  timeZone,
  userId,
}: {
  block: Pick<StudySessionBlock, "id" | "kind">;
  brainPowerBefore: number;
  /** Null when an earlier request already settled the answers. */
  energy: ProgressChange | null;
  payload: BlockPayload;
  result: BlockResult;
  seconds?: number | null;
  sessionId: string;
  source?: MissionCompletionSource;
  timeZone: string;
  userId: string;
}): Promise<StudyBlockCompletion> {
  const blockId = block.id;
  const finishDayId = (await openFinishDay({ blockId, userId })) ?? sessionId;

  const { blockResult, missions } = await settleMissions({
    blockId,
    revalidation: "skip",
    sessionId: finishDayId,
    source,
    userId,
  });

  const bossWon =
    result.checkpoint && isTricksterDuel(result.checkpoint) && result.checkpoint.passed;

  // Retries must award milestones from the original paid reward evidence.
  const reward = payload.milestoneReward ?? {
    bossWon: Boolean(bossWon),
    brainPower: { after: brainPowerBefore + result.brainPower, before: brainPowerBefore },
  };

  const milestones = await awardMilestones({
    ...getBlockMilestoneAwards({ bonusReward: null, payload, reward }),
    userId,
  });

  const [ceremony, certificates, { completedAt, story: stored }, goal] = await Promise.all([
    loadCeremony(userId),
    loadUnshownCertificates(userId),
    keepBlockStory({ blockId, userId }),
    loadBlockGoalNext({ blockId, timeZone }),
  ]);

  const facts =
    stored ??
    basicStory({
      chapter: result.finishedChapter,
      completionId: blockId,
      opening: doneBeat({ ...result, completionId: blockId, seconds, taskKind: block.kind }),
    });

  const story = facts ? await withLiveAwards({ completedAt, story: facts, userId }) : undefined;
  const goalNext = goal.next;
  const held = goalNext ? getNextHold(goalNext) : null;

  return {
    ...result,
    blockId,
    ceremony,
    certificates,
    completedMissions: blockResult?.completed ?? [],
    goalId: goal.goalId,
    milestones,
    missions,
    ...(story && { story }),
    ...(goalNext && { goalNext }),
    held,
    reached: energy ? getReached({ brainPower: reward.brainPower, energy }) : NOTHING_REACHED,
    sessionId,
  };
}
