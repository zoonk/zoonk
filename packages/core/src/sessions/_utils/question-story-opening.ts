import "server-only";
import { type Milestone, type StudySessionBlock, type TransactionClient, tables } from "@zoonk/db";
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
  const [badge] = await tx
    .insert(tables.milestones)
    .values([{ ...getTrapHunterBadge(planItemId), earnedAt, userId }])
    .onConflictDoNothing()
    .returning();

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
    total,
    userId,
  }: {
    block: StudySessionBlock;
    brainPower: number;
    checkpoint: CheckpointOutcome | null;
    completedAt: Date;
    correct: number;
    netScore: number | null;
    total: number;
    userId: string;
  },
): Promise<{ badge?: Milestone; opening: StoryFacts["opening"] }> {
  const { easyRoundId, planItemId } = readBlockPayload(block);

  if (!checkpoint || !isTricksterDuel(checkpoint)) {
    return {
      opening: doneBeat({
        brainPower,
        completionId: block.id,
        correct,
        easier: easyRoundId !== undefined,
        netScore,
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
      completes: null,
      correct: checkpoint.correct,
      id: `duelOutcome:${block.id}`,
      kind: "duelOutcome",
      outcome: checkpoint.passed ? "won" : "lost",
      passMark: checkpoint.passMark,
      ...(win && { wins: win.wins }),
    },
  };
}
