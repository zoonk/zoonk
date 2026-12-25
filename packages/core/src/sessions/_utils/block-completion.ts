import "server-only";
import { type StudySessionBlock } from "@zoonk/db";
import { loadUnshownCertificates } from "../../certificates/_utils/unshown-certificates";
import { awardMilestones } from "../../milestones/award-milestones";
import { loadCeremony } from "../../milestones/load-ceremony";
import { getTrapHunterBadge } from "../../milestones/milestone-rules";
import { loadOnboardingMissionsView } from "../../onboarding-missions/onboarding-missions-view";
import { settleLearnerOnboardingMissions } from "../../onboarding-missions/settle-onboarding-missions";
import { type ProgressChange } from "../../stats/credit-activity";
import { loadBlockGoalNext } from "../../stops/_utils/block-goal-next";
import { openFinishDay } from "../../stops/_utils/day-record";
import { getNextHold } from "../../stops/_utils/next-hold";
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
  | "topHyperdrive"
  | "total"
>;

/** A finish that asked no questions. */
export const NO_ANSWERS_RESULT: BlockResult = {
  brainPower: 0,
  capsulesOpened: 0,
  checkpoint: null,
  correct: 0,
  finishedChapter: null,
  netScore: null,
  topHyperdrive: 0,
  total: 0,
};

type MilestoneReward = NonNullable<BlockPayload["milestoneReward"]>;

export function getBlockMilestoneAwards({
  payload,
  reward,
}: {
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
    brainPowerRewards: (story?.progress ?? []).map(({ brainPower }) => brainPower),
  };
}

/** Retries replay missions without celebrating the same answer rewards again. */
export async function completeBlockMoment({
  block,
  brainPowerBefore,
  energy,
  payload,
  result,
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

  const { finished } = await settleLearnerOnboardingMissions({ userId });

  const bossWon =
    result.checkpoint && isTricksterDuel(result.checkpoint) && result.checkpoint.passed;

  // Retries must award milestones from the original paid reward evidence.
  const reward = payload.milestoneReward ?? {
    bossWon: Boolean(bossWon),
    brainPower: { after: brainPowerBefore + result.brainPower, before: brainPowerBefore },
  };

  const milestones = await awardMilestones({
    ...getBlockMilestoneAwards({ payload, reward }),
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
      completionId: blockId,
      opening: doneBeat({ ...result, completionId: blockId, taskKind: block.kind }),
    });

  const story = await withLiveAwards({ completedAt, story: facts, timeZone, userId });
  const goalNext = goal.next;
  const held = goalNext ? getNextHold(goalNext) : null;

  const onboardingMissions = await loadOnboardingMissionsView({
    finished,
    goalId: goal.goalId,
    stops: goalNext,
    userId,
  });

  return {
    ...result,
    blockId,
    ceremony,
    certificates,
    completedMissions: blockResult?.completed ?? [],
    goalId: goal.goalId,
    milestones,
    missions,
    onboardingMissions,
    ...(goalNext && { goalNext }),
    held,
    reached: energy ? getReached({ brainPower: reward.brainPower, energy }) : NOTHING_REACHED,
    sessionId,
    story,
  };
}
