import { type TransactionClient } from "@zoonk/db";

type DailyScore = { brainPower: number; correctCount: number; incorrectCount: number };

/** Exactly one daily row per learner across all goals. */
export async function upsertDailyProgress(
  tx: TransactionClient,
  params: {
    clampedEnergy: number;
    date: Date;
    durationSeconds: number;
    /** False for Brain Power that isn't a finished activity, such as the full meal. */
    finished: boolean;
    score: DailyScore;
    userId: string;
  },
): Promise<void> {
  const createData = {
    brainPowerEarned: params.score.brainPower,
    correctAnswers: params.score.correctCount,
    date: params.date,
    dayOfWeek: params.date.getUTCDay(),
    energyAtEnd: params.clampedEnergy,
    incorrectAnswers: params.score.incorrectCount,
    interactiveCompleted: Number(params.finished),
    lessonsCompleted: Number(params.finished),
    timeSpentSeconds: params.durationSeconds,
    userId: params.userId,
  };

  const updateData = {
    brainPowerEarned: { increment: params.score.brainPower },
    correctAnswers: { increment: params.score.correctCount },
    energyAtEnd: params.clampedEnergy,
    incorrectAnswers: { increment: params.score.incorrectCount },
    interactiveCompleted: { increment: Number(params.finished) },
    lessonsCompleted: { increment: Number(params.finished) },
    timeSpentSeconds: { increment: params.durationSeconds },
  };

  await tx.dailyProgress.upsert({
    create: createData,
    update: updateData,
    where: { userDate: { date: params.date, userId: params.userId } },
  });
}
