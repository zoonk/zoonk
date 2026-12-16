import { type LearningEvent, type TransactionClient } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { getLearnerLocalTime } from "../learner/_utils/local-time";
import { clampEnergy } from "../progress/energy";

/** Completion clock and decayed Energy read after taking the learner's progress lock. */
export type ProgressLock = {
  completedAt: Date;
  completionDate: Date;
  currentEnergy: number;
  /** A later activity's, which a hand-in settled after it never moves back. */
  lastActiveAt?: Date | null;
};

export type ProgressChange = { after: number; before: number };

type Outcome = Pick<
  LearningEvent,
  "brainPower" | "correctAnswers" | "energyDelta" | "incorrectAnswers" | "seconds"
>;

/** A finished activity's new row. Content ids are plain ids without foreign keys, so the row outlives the content. */
type NewRow = Outcome &
  Pick<LearningEvent, "kind" | "startedAt" | "titleSnapshot"> &
  Partial<Pick<LearningEvent, "goalId" | "lessonKind">> & { contentIds: JsonObject };

/**
 * An earlier row this finish adds its outcome to: an open lesson run (`endedAt` null), which this
 * finish counts as a finished activity, or a finished practice run extended with more answers.
 * `endedAt` is the end the caller read, so a row someone else changed since is never added to.
 */
type AddedRow = Outcome &
  Pick<LearningEvent, "endedAt" | "id"> &
  Partial<Pick<LearningEvent, "kind">> & { contentIds?: JsonObject };

export type ActivityRow = NewRow | AddedRow;

type Ended = { endedAt: Date; hour: number; localDate: Date; weekday: number };

function writeRow(tx: TransactionClient, row: ActivityRow, ended: Ended, userId: string) {
  if (!("id" in row)) {
    return tx.learningEvent.create({ data: { ...row, ...ended, userId } });
  }

  const {
    brainPower,
    correctAnswers,
    endedAt,
    energyDelta,
    id,
    incorrectAnswers,
    seconds,
    ...rest
  } = row;

  return tx.learningEvent.update({
    data: {
      ...rest,
      ...ended,
      brainPower: { increment: brainPower },
      correctAnswers: { increment: correctAnswers },
      energyDelta: { increment: energyDelta },
      incorrectAnswers: { increment: incorrectAnswers },
      seconds: { increment: seconds },
    },
    where: { endedAt, id, userId },
  });
}

function sum(rows: readonly ActivityRow[], field: keyof Outcome): number {
  return rows.reduce((total, row) => total + row[field], 0);
}

/**
 * The only way to credit an activity. Writes its ledger rows, ended at the lock's time, and adds
 * exactly what they hold to the learner's total and the day's rollup, so a total never gains what
 * the ledger doesn't show. Requires the progress lock from getCompletionEnergyContext. `brainPower`
 * is what a caller stores on the block or stop the activity finished.
 */
export async function creditActivity(
  tx: TransactionClient,
  {
    lock,
    rows,
    timeZone,
    userId,
  }: {
    lock: ProgressLock;
    rows: readonly [ActivityRow, ...ActivityRow[]];
    timeZone: string;
    userId: string;
  },
) {
  const ended = {
    endedAt: lock.completedAt,
    ...getLearnerLocalTime({ date: lock.completedAt, timeZone }),
  };

  const [first, ...rest] = rows;
  const event = await writeRow(tx, first, ended, userId);
  const others = await Promise.all(rest.map((row) => writeRow(tx, row, ended, userId)));
  const events: [LearningEvent, ...LearningEvent[]] = [event, ...others];
  const brainPower = sum(rows, "brainPower");
  const energy = clampEnergy(lock.currentEnergy + sum(rows, "energyDelta"));
  const finished = rows.some((row) => !("id" in row) || row.endedAt === null);

  const progress = await tx.userProgress.update({
    data: {
      currentEnergy: energy,
      lastActiveAt:
        lock.lastActiveAt && lock.lastActiveAt > lock.completedAt
          ? lock.lastActiveAt
          : lock.completedAt,
      totalBrainPower: { increment: brainPower },
    },
    where: { userId },
  });

  const day = {
    brainPowerEarned: brainPower,
    correctAnswers: sum(rows, "correctAnswers"),
    incorrectAnswers: sum(rows, "incorrectAnswers"),
    timeSpentSeconds: sum(rows, "seconds"),
  };

  // One row per learner and day across all goals; the day's first credit makes it studied.
  await tx.dailyProgress.upsert({
    create: {
      ...day,
      date: ended.localDate,
      dayOfWeek: ended.localDate.getUTCDay(),
      energyAtEnd: energy,
      lessonsCompleted: 1,
      userId,
    },
    update: {
      brainPowerEarned: { increment: day.brainPowerEarned },
      correctAnswers: { increment: day.correctAnswers },
      energyAtEnd: energy,
      incorrectAnswers: { increment: day.incorrectAnswers },
      lessonsCompleted: { increment: Number(finished) },
      timeSpentSeconds: { increment: day.timeSpentSeconds },
    },
    where: { userDate: { date: ended.localDate, userId } },
  });

  const after = Number(progress.totalBrainPower);

  return {
    brainPower,
    events,
    progress: {
      brainPower: { after, before: after - brainPower },
      energy: { after: energy, before: lock.currentEnergy },
    },
  };
}
