import "server-only";
import { loadUnshownCertificates } from "../../certificates/_utils/unshown-certificates";
import { awardMilestones } from "../../milestones/award-milestones";
import { loadCeremony } from "../../milestones/load-ceremony";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import { getTrapHunterBadge } from "../../milestones/milestone-rules";
import { loadBlockGoalNext } from "../../sets/_utils/block-goal-next";
import { openFinishDay } from "../../sets/_utils/day-record";
import { loadNextHold } from "../../sets/_utils/next-hold";
import { type BlockPayload } from "../block-payload";
import { isTricksterDuel } from "../brain-power";
import { type StudyBlockCompletion } from "../completion-contract";
import { type MissionCompletionSource, settleMissions } from "../missions/settle-missions";
import { NOTHING_REACHED, getReached } from "../reached";
import { basicStory, doneBeat } from "../story-facts";
import { loadCompletionQueue } from "./completion-queue";
import { keepBlockStory, withLiveAwards } from "./completion-story";
import { type ProgressChange } from "./session-progress";
import { settleSessionDay } from "./settle-session-day";

type BlockResult = Pick<
  StudyBlockCompletion,
  | "brainPower"
  | "capsulesOpened"
  | "checkpoint"
  | "correct"
  | "finishedChapter"
  | "netScore"
  | "reminderOffer"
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
    badges: reward?.bossWon && planItemId ? [getTrapHunterBadge(planItemId)] : [],
    brainPower: reward?.brainPower ?? story?.brainPower ?? null,
    brainPowerRewards: [
      ...(story?.progress ?? []).map(({ brainPower }) => brainPower),
      ...(bonusReward ? [bonusReward] : []),
    ],
  };
}

type BlockDay = Parameters<typeof settleSessionDay>[0] & { blockId: string };

/**
 * A block's missions belong to the day it was finished on. One finished on the day it started
 * settles with its own record, as every block did; one finished on a later day settles the missions
 * of that day's record of the goal.
 */
async function settleBlockDay(day: BlockDay) {
  const { blockId, sessionId, userId } = day;
  const finishDayId = await openFinishDay({ blockId, userId });

  if (!finishDayId || finishDayId === sessionId) {
    return settleSessionDay(day);
  }

  const settled = await settleMissions({ ...day, revalidation: "skip", sessionId: finishDayId });
  return { missionResult: settled.blockResult ?? { completed: [] }, missions: settled.missions };
}

/** Retries replay missions without celebrating the same answer rewards again. */
export async function completeBlockMoment({
  blockId,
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
  blockId: string;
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
  const settled = await settleBlockDay({ blockId, sessionId, source, timeZone, userId });
  const { missionResult } = settled;

  const bossWon =
    result.checkpoint && isTricksterDuel(result.checkpoint) && result.checkpoint.passed;

  // Retries must award milestones from the original paid reward evidence.
  const reward = payload.milestoneReward ?? {
    bossWon: Boolean(bossWon),
    brainPower: { after: brainPowerBefore + result.brainPower, before: brainPowerBefore },
  };

  // The completion carries the settled queue, so its next step and aside never depend on an earlier lesson prefetch.
  const [milestones, queue] = await Promise.all([
    awardMilestones({ ...getBlockMilestoneAwards({ bonusReward: null, payload, reward }), userId }),
    loadCompletionQueue({ blockId, sessionId, timeZone, userId }),
  ]);

  const [ceremony, certificates, { completedAt, story: stored }] = await Promise.all([
    loadCeremony(userId),
    loadUnshownCertificates(userId),
    keepBlockStory({ blockId, userId }),
  ]);

  const block = queue.blocks.find((candidate) => candidate.id === blockId);

  const facts =
    stored ??
    (block &&
      basicStory({
        chapter: result.finishedChapter,
        completionId: blockId,
        opening: doneBeat({ ...result, completionId: blockId, seconds, taskKind: block.kind }),
      }));

  const story = facts ? await withLiveAwards({ completedAt, story: facts, userId }) : undefined;
  const goalNext = await loadBlockGoalNext({ blockId, timeZone });
  const held = queue.held ?? (goalNext ? await loadNextHold({ next: goalNext, userId }) : null);

  return {
    ...queue,
    ...result,
    blockId,
    ceremony,
    certificates,
    completedMissions: missionResult.completed,
    fullMeal: { bonus: 0, paid: false },
    milestones,
    missions: settled.missions,
    ...(story && { story }),
    ...(goalNext && { goalNext }),
    held,
    reached: energy ? getReached({ brainPower: reward.brainPower, energy }) : NOTHING_REACHED,
  };
}
