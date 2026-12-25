import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, describe, expect, it } from "vitest";
import { linkGuestAccount } from "../../../auth/src/guests/link-guest-account";
import { registerServerSinks } from "../server-sinks";

async function learnerOnMissions({
  isAnonymous,
  skipped,
}: {
  isAnonymous: boolean;
  skipped: string[];
}) {
  const user = await userFixture();
  await db.update(tables.users).set({ isAnonymous }).where(eq(tables.users.id, user.id));
  await goalFixture({ userId: user.id });
  await db.insert(tables.onboardingMissions).values({ done: ["goal"], skipped, userId: user.id });
  return user.id;
}

describe("linking a guest's onboarding missions", () => {
  beforeAll(() => {
    registerServerSinks();
  });

  it("ends them when the guest's and the account's skips together close every mission", async () => {
    const guestId = await learnerOnMissions({
      isAnonymous: true,
      skipped: ["firstSteps", "courses", "exams"],
    });

    const accountId = await learnerOnMissions({
      isAnonymous: false,
      skipped: ["studyTools", "practice", "languages"],
    });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.onboardingMissions.findFirst({ where: { userId: accountId } }),
    ).resolves.toMatchObject({ resolvedAt: expect.any(Date) });
  });
});
