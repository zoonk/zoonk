import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { getMockPaperWriting } from "./mock-paper-writing";

const DAY_1 = { area: null, day: 1, kind: "full" } as const;
const DAY_1_PAPER = JSON.stringify(["full", 1, null]);

async function owedAsk({
  goalId,
  paper,
  userId,
}: {
  goalId: string;
  paper?: string;
  userId: string;
}) {
  return db
    .insert(tables.followUps)
    .values({
      input: { examBlueprintId: null, goalId, later: false, ...(paper && { paper }) },
      key: goalId,
      kind: "prepareMockSupply",
      userId,
    })
    .returning()
    .then(foundRow);
}

describe(getMockPaperWriting, () => {
  it("names the anytime mock the learner asked for, owed while its ask hasn't ended", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      kind: "exam",
      requestedMock: { papers: [DAY_1_PAPER], shape: DAY_1 },
      userId: user.id,
    });

    mockSession(user.id);
    const ask = await owedAsk({ goalId: goal.id, paper: DAY_1_PAPER, userId: user.id });

    await expect(getMockPaperWriting({ goalId: goal.id })).resolves.toStrictEqual({
      goalId: goal.id,
      owed: true,
      paper: DAY_1_PAPER,
      status: "ready",
    });

    await db.delete(tables.followUps).where(eq(tables.followUps.id, ask.id));

    await expect(getMockPaperWriting({ goalId: goal.id })).resolves.toMatchObject({
      owed: false,
      paper: DAY_1_PAPER,
    });
  });

  it("never reads another learner's goal", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);

    const [goal, ownGoal] = await Promise.all([
      goalFixture({ kind: "exam", userId: owner.id }),
      goalFixture({ kind: "exam", userId: other.id }),
    ]);

    mockSession(other.id);

    await expect(getMockPaperWriting({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getMockPaperWriting({ goalId: ownGoal.id })).resolves.toStrictEqual({
      goalId: ownGoal.id,
      owed: false,
      paper: null,
      status: "ready",
    });
  });
});
