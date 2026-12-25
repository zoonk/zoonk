import { db, eq, tables } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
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

  it("asks for the next lessons of the goal the guest planned, so lesson 2 is written by the time it's started", async () => {
    const [guestId, accountId] = await Promise.all([learner(true), learner(false)]);
    const goal = await goalFixture({ userId: guestId });
    await planFixture({ goalId: goal.id });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(listOwed(accountId)).resolves.toStrictEqual([
      {
        input: { goalId: goal.id, lessonsAskedAt: expect.any(Number) },
        key: goal.id,
        kind: "prepareGoalLessons",
      },
    ]);
  });

  it("leaves the account's own goals alone", async () => {
    const [guestId, accountId] = await Promise.all([learner(true), learner(false)]);
    const own = await goalFixture({ userId: accountId });
    await planFixture({ goalId: own.id });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(listOwed(accountId)).resolves.toStrictEqual([]);
  });
});
