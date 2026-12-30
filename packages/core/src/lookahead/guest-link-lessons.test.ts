import { db, eq, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, describe, expect, it } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { listOwed } from "../_test-utils/follow-ups";
import { registerServerSinks } from "../server-sinks";

async function learner(isAnonymous: boolean) {
  const user = await userFixture();
  await db.update(tables.users).set({ isAnonymous }).where(eq(tables.users.id, user.id));
  return user.id;
}

describe("a guest's lessons after they make an account", () => {
  beforeAll(() => {
    registerServerSinks();
  });

  it.each([
    ["the next lessons of the goal the guest planned", "completed"],
    ["a lesson 1 the guest was refused, without waiting for its plan", "pending"],
  ] as const)("asks for %s, so it's written by the time it's started", async (_, contentStatus) => {
    const [guestId, accountId, lesson] = await Promise.all([
      learner(true),
      learner(false),
      libraryLessonFixture({ contentStatus }),
    ]);

    const goal = await goalFixture({
      openingLessonId: lesson.id,
      planRevealedAt: null,
      userId: guestId,
    });

    await planFixture({ goalId: goal.id });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const next = {
      input: { goalId: goal.id, lessonsAskedAt: expect.any(Number) },
      key: goal.id,
      kind: "prepareGoalLessons",
    };

    const first = { input: { lessonId: lesson.id }, key: lesson.id, kind: "writeLesson" };

    await expect(listOwed(accountId)).resolves.toStrictEqual(
      contentStatus === "pending" ? [next, first] : [next],
    );
  });

  it("leaves the account's own goals alone", async () => {
    const [guestId, accountId] = await Promise.all([learner(true), learner(false)]);
    const own = await goalFixture({ userId: accountId });
    await planFixture({ goalId: own.id });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(listOwed(accountId)).resolves.toStrictEqual([]);
  });
});
