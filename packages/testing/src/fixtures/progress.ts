import { db, foundRow, tables } from "@zoonk/db";

export async function dailyProgressFixtureMany(
  inputs: {
    brainPowerEarned?: number;
    correctAnswers?: number;
    date: Date;
    energyAtEnd?: number;
    incorrectAnswers?: number;
    lessonsCompleted?: number;
    timeSpentSeconds?: number;
    userId: string;
  }[],
) {
  return db
    .insert(tables.dailyProgress)
    .values(
      inputs.map((input) => ({
        brainPowerEarned: input.brainPowerEarned ?? 0,
        correctAnswers: input.correctAnswers ?? 0,
        date: input.date,
        dayOfWeek: input.date.getUTCDay(),
        energyAtEnd: input.energyAtEnd ?? 0,
        incorrectAnswers: input.incorrectAnswers ?? 0,
        lessonsCompleted: input.lessonsCompleted ?? 0,
        timeSpentSeconds: input.timeSpentSeconds ?? 0,
        userId: input.userId,
      })),
    );
}

const DEFAULT_ENERGY = 50;

export async function userProgressFixture(attrs: {
  currentEnergy?: number;
  lastActiveAt?: Date;
  totalBrainPower?: bigint;
  userId: string;
}) {
  const data = {
    currentEnergy: attrs.currentEnergy ?? DEFAULT_ENERGY,
    lastActiveAt: attrs.lastActiveAt ?? new Date(),
    totalBrainPower: attrs.totalBrainPower ?? 0n,
  };

  return db
    .insert(tables.userProgress)
    .values({ ...data, userId: attrs.userId })
    .onConflictDoUpdate({ set: data, target: tables.userProgress.userId })
    .returning()
    .then(foundRow);
}
