import { db, eq, tables } from "@zoonk/db";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { getAllowance } from "../entitlements/get-allowance";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "../stops/_test-utils/path-goal";
import { readNext } from "../stops/_test-utils/play-stop";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

async function reachedCall({ plus = false } = {}) {
  freezeClock(PATH_NOW);

  const fixture = await pathGoalFixture({
    chapters: [
      { lessons: 6, title: "At the café" },
      { lessons: 2, title: "At the market" },
      { lessons: 6, title: "At the station" },
    ],
    goal: { kind: "language", targetLanguage: "es" },
  });

  const { items, user } = fixture;

  await settleItems({ ids: items.slice(0, 8).map(({ id }) => id) });

  if (plus) {
    await subscriptionFixture({ referenceId: user.id });
  }

  return { ...fixture, call: pick(items, 8) };
}

describe("a language's call, opened by its plan item", () => {
  it("needs Plus, and doesn't hold up a learner without it", async () => {
    const { call, goal, user } = await reachedCall();

    await expect(getChallenge({ planItemId: call.id })).resolves.toMatchObject({
      challenge: {
        call: { targetLanguage: "es" },
        kind: "weekly",
        locked: true,
        questions: 0,
        status: "plusRequired",
      },
    });

    await expect(startChallenge({ input: {}, planItemId: call.id })).resolves.toStrictEqual({
      status: "plusRequired",
    });

    const next = await readNext(goal.id);

    expect(next.block.stops.map(({ planItemId }) => planItemId)).not.toContain(call.id);

    await expect(getAllowance()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: "conversation", usedLast30Days: 0, usedToday: 0 }),
      ]),
    });

    await expect(
      db.$count(tables.languageConversations, eq(tables.languageConversations.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("starts for a learner with Plus", async () => {
    const { call } = await reachedCall({ plus: true });

    await expect(getChallenge({ planItemId: call.id })).resolves.toMatchObject({
      challenge: { call: { targetLanguage: "es" }, locked: false, questions: 0 },
    });

    await expect(startChallenge({ input: {}, planItemId: call.id })).resolves.toMatchObject({
      status: "ready",
    });
  });
});
