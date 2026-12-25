import { db, eq, foundRow, sum, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { getCompletionEnergyContext } from "./completion-energy";
import { type ActivityRow, creditActivity } from "./credit-activity";
import { startLearningEvent } from "./record-learning-event";

function credit(userId: string, rows: [ActivityRow, ...ActivityRow[]]) {
  return db.transaction(async (tx) => {
    const lock = await getCompletionEnergyContext({ timeZone: "UTC", transaction: tx, userId });
    return creditActivity(tx, { lock, rows, timeZone: "UTC", userId });
  });
}

async function expectTotalsMatchLedger(userId: string) {
  const [progress, days, ledger] = await Promise.all([
    db.query.userProgress.findFirst({ where: { userId } }).then(foundRow),
    db.query.dailyProgress.findMany({ where: { userId } }),
    db
      .select({
        brainPower: sum(tables.learningEvents.brainPower).mapWith(Number),
        correctAnswers: sum(tables.learningEvents.correctAnswers).mapWith(Number),
        incorrectAnswers: sum(tables.learningEvents.incorrectAnswers).mapWith(Number),
        seconds: sum(tables.learningEvents.seconds).mapWith(Number),
      })
      .from(tables.learningEvents)
      .where(eq(tables.learningEvents.userId, userId))
      .then(foundRow),
  ]);

  expect(Number(progress.totalBrainPower)).toBe(ledger.brainPower);

  expect(days).toMatchObject([
    {
      brainPowerEarned: ledger.brainPower,
      correctAnswers: ledger.correctAnswers,
      incorrectAnswers: ledger.incorrectAnswers,
      lessonsCompleted: 1,
      timeSpentSeconds: ledger.seconds,
    },
  ]);
}

describe(creditActivity, () => {
  it("adds to the total and the day exactly what the ledger rows it wrote hold", async () => {
    const user = await userFixture();

    const lesson = await db.transaction((tx) =>
      startLearningEvent(tx, {
        contentIds: {},
        kind: "lesson",
        startedAt: new Date(),
        timeZone: "UTC",
        titleSnapshot: null,
        userId: user.id,
      }),
    );

    const outcome = { correctAnswers: 2, energyDelta: 1, incorrectAnswers: 1, seconds: 40 };

    const first = await credit(user.id, [
      { ...outcome, brainPower: 30, endedAt: null, id: lesson.id, kind: "lesson" },
      {
        ...outcome,
        brainPower: 12,
        contentIds: {},
        kind: "questions",
        startedAt: new Date(),
        titleSnapshot: null,
      },
    ]);

    expect(first.brainPower).toBe(42);

    await expectTotalsMatchLedger(user.id);

    const [, practice] = first.events;

    const extended = await credit(user.id, [
      { ...outcome, brainPower: 5, endedAt: practice?.endedAt ?? null, id: practice?.id ?? "" },
    ]);

    expect(extended.progress.brainPower).toStrictEqual({ after: 47, before: 42 });

    await expectTotalsMatchLedger(user.id);
  });
});
