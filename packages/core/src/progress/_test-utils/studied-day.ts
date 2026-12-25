import { dailyProgressFixtureMany, userProgressFixture } from "@zoonk/testing/fixtures/progress";

/** A learner whose only day of study was `date`: one lesson, two minutes, 9 of 12 right. */
export function studiedDayFixture({ date, userId }: { date: Date; userId: string }) {
return Promise.all([
      userProgressFixture({
        currentEnergy: 80,
        lastActiveAt: date,
        totalBrainPower: 15_000n,
        userId,
      }),
      dailyProgressFixtureMany([
        {
          correctAnswers: 9,
          date,
          energyAtEnd: 80,
          incorrectAnswers: 3,
          lessonsCompleted: 1,
          timeSpentSeconds: 120,
          userId,
        },
      ]),
    ]);
}
