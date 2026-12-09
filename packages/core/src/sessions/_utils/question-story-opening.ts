import "server-only";
import { type Milestone, type StudySessionBlock, type TransactionClient } from "@zoonk/db";
import { type CheckpointOutcome } from "../../checkpoints/_utils/checkpoint-outcome";
import { countChallengeWins, findChallengeWin } from "../../milestones/_utils/challenge-wins";
import { getTrapHunterBadge } from "../../milestones/milestone-rules";
import { readBlockPayload } from "../block-payload";
import { isTricksterDuel } from "../brain-power";
import { type StoryFacts, doneBeat } from "../story-facts";

async function recordDuelWin(
  tx: TransactionClient,
  { earnedAt, planItemId, userId }: { earnedAt: Date; planItemId: string; userId: string },
) {
  const [badge] = await tx.milestone.createManyAndReturn({
    data: [{ ...getTrapHunterBadge(planItemId), earnedAt, userId }],
    skipDuplicates: true,
  });

  const receipt = badge ?? (await findChallengeWin({ planItemId, userId }, tx));

  return receipt
    ? { badge, badgeId: receipt.id, wins: await countChallengeWins(userId, tx, receipt) }
    : null;
}

export async function settleQuestionStoryOpening(
  tx: TransactionClient,
  {
    block,
    brainPower,
    checkpoint,
    completedAt,
    correct,
    netScore,
    seconds,
    total,
    userId,
  }: {
    block: StudySessionBlock;
    brainPower: number;
    checkpoint: CheckpointOutcome | null;
    completedAt: Date;
    correct: number;
    netScore: number | null;
    seconds: number;
    total: number;
    userId: string;
  },
): Promise<{ badge?: Milestone; opening: StoryFacts["opening"] }> {
  const { planItemId, timing } = readBlockPayload(block);
  const storySeconds = timing || block.startedAt ? seconds : null;

  if (!checkpoint || !isTricksterDuel(checkpoint)) {
    return {
      opening: doneBeat({
        brainPower,
        completionId: block.id,
        correct,
        netScore,
        seconds: storySeconds,
        taskKind: block.kind,
        total,
      }),
    };
  }

  const win =
    checkpoint.passed && planItemId
      ? await recordDuelWin(tx, { earnedAt: completedAt, planItemId, userId })
      : null;

  return {
    badge: win?.badge,
    opening: {
      answered: checkpoint.total,
      badgeId: win?.badgeId ?? null,
      brainPower,
      correct: checkpoint.correct,
      id: `duelOutcome:${block.id}`,
      kind: "duelOutcome",
      outcome: checkpoint.passed ? "won" : "lost",
      passMark: checkpoint.passMark,
      seconds: storySeconds,
      ...(win && { wins: win.wins }),
    },
  };
}
