import { countRows, prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { getAllowance } from "../entitlements/get-allowance";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "../stops/_test-utils/path-goal";
import { readNext } from "../stops/_test-utils/play-stop";
import { getChallenge } from "./get-challenge";
import { startChallenge } from "./start-challenge";

async function reachedUnitCall({ plus = false } = {}) {
  freezeClock();
  vi.setSystemTime(PATH_NOW);

  const fixture = await pathGoalFixture({
    chapters: [
      { lessons: 2, title: "At the café" },
      { lessons: 2, title: "At the station" },
    ],
    goal: { kind: "language", targetLanguage: "es" },
  });

  const { items, user } = fixture;

  await settleItems({ ids: items.slice(0, 2).map(({ id }) => id) });

  if (plus) {
    await prisma.orm.public.Subscription.create({
      plan: "plus",
      provider: "zoonk",
      referenceId: user.id,
      status: "active",
    });
  }

  return { ...fixture, call: pick(items, 2) };
}

describe("a language unit's call, opened by its plan item", () => {
  it("needs Plus, and leaves a free learner the unit's practice", async () => {
    const { call, goal, user } = await reachedUnitCall();

    await expect(getChallenge({ input: {}, planItemId: call.id })).resolves.toMatchObject({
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

    expect(next.block.stops.at(-1)).toMatchObject({
      key: next.nextKey,
      kind: "practice",
      planItemId: call.id,
    });

    await expect(getAllowance()).resolves.toMatchObject({
      items: expect.arrayContaining([
        expect.objectContaining({ kind: "conversation", usedLast30Days: 0, usedToday: 0 }),
      ]),
    });

    await expect(
      countRows(prisma.orm.public.LanguageConversation.where({ userId: user.id })),
    ).resolves.toBe(0);
  });

  it("starts for a learner with Plus", async () => {
    const { call } = await reachedUnitCall({ plus: true });

    await expect(getChallenge({ input: {}, planItemId: call.id })).resolves.toMatchObject({
      challenge: { call: { targetLanguage: "es" }, locked: false, questions: 0 },
    });

    await expect(startChallenge({ input: {}, planItemId: call.id })).resolves.toMatchObject({
      status: "ready",
    });
  });
});
