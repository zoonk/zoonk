import "server-only";
import { loadUnshownCertificates } from "../../certificates/_utils/unshown-certificates";
import { awardMilestones } from "../../milestones/award-milestones";
import { loadCeremony } from "../../milestones/load-ceremony";
import { type BrainPowerReward } from "../../milestones/milestone-reward";
import { getTrapHunterBadge } from "../../milestones/milestone-rules";
import { loadBlockGoalNext } from "../../sets/_utils/block-goal-next";
import { withSetDone } from "../../sets/_utils/set-done";
import { type BlockPayload } from "../block-payload";
import { isTricksterDuel } from "../brain-power";
import { type StudyBlockCompletion } from "../completion-contract";
import { getMissionBonus } from "../missions";
import { type MissionCompletionSource } from "../missions/settle-missions";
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
  const settled = await settleSessionDay({ blockId, sessionId, source, timeZone, userId });

  const { missionResult } = settled;
  const bonus = getMissionBonus(settled.missions);
  const fullMeal = missionResult.fullMealPaid ? bonus : 0;

  const bossWon =
    result.checkpoint && isTricksterDuel(result.checkpoint) && result.checkpoint.passed;

  // Retries must award milestones from the original paid reward evidence.
  const reward = payload.milestoneReward ?? {
    bossWon: Boolean(bossWon),
    brainPower: { after: brainPowerBefore + result.brainPower, before: brainPowerBefore },
  };

  // The completion carries the settled queue, so its next step and aside never depend on an earlier lesson prefetch.
  const [milestones, queue] = await Promise.all([
    awardMilestones({
      ...getBlockMilestoneAwards({ bonusReward: settled.fullMealReward, payload, reward }),
      userId,
    }),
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

  const awarded = facts ? await withLiveAwards({ completedAt, story: facts, userId }) : undefined;
  const story = awarded && (await withSetDone({ blockId, story: awarded }));
  const goalNext = await loadBlockGoalNext({ blockId, timeZone });

  return {
    ...queue,
    ...result,
    blockId,
    brainPower: result.brainPower + fullMeal,
    ceremony,
    certificates,
    completedMissions: missionResult.completed,
    fullMeal: { bonus, paid: missionResult.fullMealPaid },
    milestones,
    missions: settled.missions,
    ...(story && { story }),
    ...(goalNext && { goalNext }),
    reached: energy
      ? getReached({
          brainPower: {
            after: reward.brainPower.after + fullMeal,
            before: reward.brainPower.before,
          },
          energy,
        })
      : NOTHING_REACHED,
  };
}
