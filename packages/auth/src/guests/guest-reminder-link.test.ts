import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import {
  createTestEmail,
  guestAuth,
  signInAsGuest,
  signInWithOneTimeToken,
  signInWithPassword,
  signUp,
} from "./_test-utils/guest-auth";
import { createLearner } from "./_test-utils/learner-data";
import { linkGuestAccount } from "./link-guest-account";

const EARLY = new Date("2026-09-01T10:00:00Z");
const LATE = new Date("2026-09-05T10:00:00Z");
const MONDAY = new Date("2026-09-07T00:00:00Z");
const TUESDAY = new Date("2026-09-08T00:00:00Z");

describe("guest study reminder linking", () => {
  it("moves the guest's reminder, phone included, to an account without one", async () => {
    const { guestId, headers } = await signInAsGuest();
    const guestSession = await guestAuth.api.getSession({ headers });

    const token = `guest-phone-${randomUUID()}`;

    await db
      .insert(tables.studyReminders)
      .values({
        enabledAt: EARLY,
        locale: "pt",
        offeredAt: EARLY,
        processedOn: MONDAY,
        pushLabel: "Phone",
        pushOn: true,
        pushPlatform: "ios",
        pushSessionId: guestSession!.session.id,
        pushToken: token,
        time: "07:30",
        userId: guestId,
      });

    const account = await signUp({ email: createTestEmail(), headers });
    const accountSession = await guestAuth.api.getSession({ headers: account.headers });
    const accountId = account.userId;

    const reminder = foundRow(
      await db.query.studyReminders.findFirst({ where: { userId: accountId } }),
    );

    expect(reminder).toMatchObject({
      locale: "pt",
      offeredAt: EARLY,
      processedOn: MONDAY,
      pushOn: true,
      pushSessionId: accountSession!.session.id,
      pushToken: token,
      time: "07:30",
    });

    await expect(
      db.query.sessions.findFirst({ where: { id: guestSession!.session.id } }),
    ).resolves.toBeUndefined();

    await db.delete(tables.sessions).where(eq(tables.sessions.id, accountSession!.session.id));

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: accountId } }).then(foundRow),
    ).resolves.toMatchObject({ pushSessionId: null });
  });

  it.each(["password", "token"] as const)(
    "keeps a guest phone when linking through %s sign-in",
    async (method) => {
      const email = createTestEmail();
      const account = await signUp({ email });
      const { guestId, headers } = await signInAsGuest();
      const guestSession = await guestAuth.api.getSession({ headers });

      await db
        .insert(tables.studyReminders)
        .values({
          locale: "en",
          pushLabel: "Phone",
          pushOn: true,
          pushPlatform: "android",
          pushSessionId: guestSession!.session.id,
          pushToken: randomUUID(),
          time: "19:00",
          userId: guestId,
        });

      const token =
        method === "password"
          ? await signInWithPassword({ email, headers }).then((signedIn) => signedIn.token)
          : await signInWithOneTimeToken({ email, guestHeaders: headers }).then(
              (signedIn) => signedIn.session.token,
            );

      const session = foundRow(await db.query.sessions.findFirst({ where: { token } }));

      await expect(
        db.query.studyReminders.findFirst({ where: { userId: account.userId } }).then(foundRow),
      ).resolves.toMatchObject({ pushOn: true, pushSessionId: session.id });
    },
  );

  it("rebinds a retained account phone registered by the guest session", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const [accountSession, guestSession] = await Promise.all(
      [accountId, guestId].map((userId) =>
        db
          .insert(tables.sessions)
          .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId })
          .returning()
          .then(foundRow),
      ),
    );

    await db
      .insert(tables.studyReminders)
      .values({
        locale: "en",
        pushLabel: "Phone",
        pushOn: true,
        pushPlatform: "ios",
        pushSessionId: guestSession!.id,
        pushToken: randomUUID(),
        time: "20:00",
        userId: accountId,
      });

    await linkGuestAccount({
      account: { id: accountId },
      guestSessionId: guestSession!.id,
      guestUserId: guestId,
      sessionId: accountSession!.id,
    });

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: accountId } }).then(foundRow),
    ).resolves.toMatchObject({ pushOn: true, pushSessionId: accountSession!.id, time: "20:00" });
  });

  it("keeps the account's choices, the earliest offer and the latest processed day", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    await Promise.all([
      db
        .insert(tables.studyReminders)
        .values({
          emailOn: true,
          locale: "en",
          offeredAt: LATE,
          processedOn: MONDAY,
          time: "20:00",
          userId: accountId,
        }),
      db
        .insert(tables.studyReminders)
        .values({
          locale: "pt",
          offeredAt: EARLY,
          processedOn: TUESDAY,
          pushLabel: "Phone",
          pushOn: true,
          pushPlatform: "android",
          pushToken: `guest-phone-${randomUUID()}`,
          time: "07:30",
          userId: guestId,
        }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    const reminders = await db.query.studyReminders.findMany({
      where: { userId: { in: [accountId, guestId] } },
    });

    expect(reminders).toStrictEqual([
      expect.objectContaining({
        emailOn: true,
        locale: "en",
        offeredAt: EARLY,
        processedOn: TUESDAY,
        pushOn: false,
        pushToken: null,
        time: "20:00",
        userId: accountId,
      }),
    ]);
  });

  it("turns on what a guest asked for just before logging in, at the time they picked", async () => {
    const [accountId, guestId] = await Promise.all([
      createLearner({ isAnonymous: false }),
      createLearner({ isAnonymous: true }),
    ]);

    const accountToken = randomUUID();

    await Promise.all([
      db
        .insert(tables.studyReminders)
        .values({
          locale: "en",
          offeredAt: EARLY,
          pushLabel: "Phone",
          pushOn: true,
          pushPlatform: "ios",
          pushToken: accountToken,
          time: "19:00",
          updatedAt: EARLY,
          userId: accountId,
        }),
      db
        .insert(tables.studyReminders)
        .values({
          emailOn: true,
          enabledAt: LATE,
          locale: "pt",
          offeredAt: LATE,
          time: "12:15",
          userId: guestId,
        }),
    ]);

    await linkGuestAccount({ account: { id: accountId }, guestUserId: guestId });

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: accountId } }).then(foundRow),
    ).resolves.toMatchObject({
      emailOn: true,
      enabledAt: LATE,
      locale: "pt",
      offeredAt: EARLY,
      pushOn: true,
      pushToken: accountToken,
      time: "12:15",
    });
  });
});
