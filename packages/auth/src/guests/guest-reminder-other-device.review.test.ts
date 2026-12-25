import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

describe("guest linking from another of the guest's devices", () => {
  it("does not hand a phone whose guest session is ending to the linking device's account session", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const [phoneGuestSession, tabletGuestSession, tabletAccountSession] = await Promise.all([
      db
        .insert(tables.sessions)
        .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.sessions)
        .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: guestId })
        .returning()
        .then(foundRow),
      db
        .insert(tables.sessions)
        .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: accountId })
        .returning()
        .then(foundRow),
    ]);

    await db
      .insert(tables.studyReminders)
      .values({
        locale: "en",
        pushLabel: "Phone 1",
        pushOn: true,
        pushPlatform: "android",
        pushSessionId: phoneGuestSession.id,
        pushToken: randomUUID(),
        time: "19:00",
        userId: guestId,
      });

    await linkGuestAccount({
      account: { id: accountId },
      guestSessionId: tabletGuestSession.id,
      guestUserId: guestId,
      sessionId: tabletAccountSession.id,
    });

    await expect(
      db.query.sessions.findFirst({ where: { id: phoneGuestSession.id } }),
    ).resolves.toBeUndefined();

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: accountId } }).then(foundRow),
    ).resolves.toMatchObject({ pushSessionId: null });
  });
});
