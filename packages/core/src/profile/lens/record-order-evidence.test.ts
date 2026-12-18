import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { recordFinishedLessonOrder } from "./_utils/record-order-evidence";
import { getLessonOrder } from "./get-lesson-order";
import { setLessonOrder } from "./set-lesson-order";

async function learnerWithGoal() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });

  await prisma.userLearningProfile.create({ data: { activeGoalId: goal.id, userId: user.id } });
  mockSession(user.id);

  return { goalId: goal.id, userId: user.id };
}

async function finish(
  { goalId, userId }: { goalId: string; userId: string },
  overrides: ("explainFirst" | "tryFirst" | null)[],
) {
  for (const override of overrides) {
    // oxlint-disable-next-line no-await-in-loop -- each completion reads the evidence the one before it saved.
    await prisma.$transaction((tx) =>
      recordFinishedLessonOrder(tx, {
        isFirstCompletion: true,
        now: new Date(),
        override,
        runId: crypto.randomUUID(),
        sessionGoalId: goalId,
        userId,
      }),
    );
  }
}

describe("the goal's lesson order after finished lessons", () => {
  it("changes the order the app set once the learner keeps switching, says so once, then holds", async () => {
    const learner = await learnerWithGoal();

    await finish(learner, ["explainFirst", null, "explainFirst"]);

    await expect(getLessonOrder()).resolves.toMatchObject({ setBy: null, value: "tryFirst" });

    await finish(learner, ["explainFirst"]);

    await expect(getLessonOrder()).resolves.toStrictEqual({
      goalId: learner.goalId,
      noticeOwed: true,
      setBy: "app",
      value: "explainFirst",
    });

    await finish(learner, [null]);

    await expect(getLessonOrder()).resolves.toMatchObject({ noticeOwed: false });
  });

  it("refuses another learner's goal", async () => {
    const [mine, theirs] = [await learnerWithGoal(), await learnerWithGoal()];
    mockSession(mine.userId);

    await expect(
      setLessonOrder({ goalId: theirs.goalId, order: "explainFirst" }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });
});
