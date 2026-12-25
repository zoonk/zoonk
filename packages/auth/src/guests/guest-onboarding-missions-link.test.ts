import { db, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { createGoal, createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

const RESOLVED = new Date("2026-09-01T10:00:00Z");

async function guestOnMissions(done: string[], skipped: string[] = []) {
  const guestId = await createLearner({ isAnonymous: true });
  await createGoal(guestId);
  await db.insert(tables.onboardingMissions).values({ done, skipped, userId: guestId });
  return guestId;
}

function readMissions(userId: string) {
  return db.query.onboardingMissions.findFirst({ where: { userId } });
}

describe("guest onboarding missions linking", () => {
  it("moves the guest's missions to an account with no goal", async () => {
    const guestId = await guestOnMissions(["goal", "lesson"], ["exams"]);
    const accountId = await createLearner({ isAnonymous: false });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(readMissions(accountId)).resolves.toMatchObject({
      done: ["goal", "lesson"],
      resolvedAt: null,
      skipped: ["exams"],
    });
  });

  it("unites both when the account is on missions too, keeping the account's end", async () => {
    const guestId = await guestOnMissions(["goal", "lesson"], ["exams"]);
    const accountId = await createLearner({ isAnonymous: false });
    await createGoal(accountId);

    await db
      .insert(tables.onboardingMissions)
      .values({
        done: ["goal", "plan"],
        resolvedAt: RESOLVED,
        skipped: ["courses"],
        userId: accountId,
      });

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(readMissions(accountId)).resolves.toMatchObject({
      done: ["goal", "plan", "lesson"],
      resolvedAt: RESOLVED,
      skipped: ["courses", "exams"],
    });
  });

  it("keeps an account that had goals before missions on daily missions", async () => {
    const guestId = await guestOnMissions(["goal"]);
    const accountId = await createLearner({ isAnonymous: false });
    await createGoal(accountId);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(readMissions(accountId)).resolves.toBeUndefined();
  });
});
