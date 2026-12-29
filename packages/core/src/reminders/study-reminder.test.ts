import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { mockAccountSession, mockAdminSession, mockSession } from "../_test-utils/mock-session";
import { withOneFreeConnection } from "../_test-utils/one-free-connection";
import { setMessageLanguage } from "../users/set-message-language";
import { claimStudyReminderOffer } from "./claim-study-reminder-offer";
import { signStudyReminderUnsubscribeToken, turnOffStudyReminderEmail } from "./email-unsubscribe";
import { getStudyReminder, getStudyReminderForAdmin } from "./get-study-reminder";
import { selectStudyReminderPhone } from "./study-reminder-phone";
import { updateStudyReminder } from "./update-study-reminder";

async function signIn({
  isAnonymous = false,
  user,
}: {
  isAnonymous?: boolean;
  user: Awaited<ReturnType<typeof userFixture>>;
}) {
  const session = foundRow(
    await db
      .insert(tables.sessions)
      .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: user.id })
      .returning(),
  );

  mockAccountSession({ isAnonymous, sessionId: session.id, user });
  return session;
}

async function accountLearner() {
  const user = await userFixture();
  await signIn({ user });
  return user;
}

async function endSession(id: string, how: "deleted" | "expired") {
  const session = eq(tables.sessions.id, id);

  await (how === "deleted"
    ? db.delete(tables.sessions).where(session)
    : db
        .update(tables.sessions)
        .set({ expiresAt: new Date(0) })
        .where(session));
}

async function readEnabledAt(userId: string) {
  const reminder = foundRow(await db.query.studyReminders.findFirst({ where: { userId } }));
  return reminder.enabledAt;
}

function phone(label = "Ana's iPhone") {
  return { label, locale: "en" as const, platform: "ios" as const, token: `token-${randomUUID()}` };
}

describe("study reminder settings", () => {
  it("reads defaults in the active goal's zone without saving anything", async () => {
    const user = await accountLearner();

    const goal = await goalFixture({ timezone: "America/Sao_Paulo", userId: user.id });

    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    await expect(getStudyReminder()).resolves.toStrictEqual({
      email: { address: user.email, on: false },
      push: { on: false, phone: null },
      quiet: false,
      time: "19:00",
      timeZone: "America/Sao_Paulo",
    });

    await expect(
      db.$count(tables.studyReminders, eq(tables.studyReminders.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("saves a first reminder and phone while other requests hold every database connection but one", async () => {
    const user = await accountLearner();
    const goal = await goalFixture({ userId: user.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    await expect(
      withOneFreeConnection(() => selectStudyReminderPhone(phone())),
    ).resolves.toMatchObject({ reminder: { push: { phone: { label: "Ana's iPhone" } } } });

    await db.delete(tables.studyReminders).where(eq(tables.studyReminders.userId, user.id));

    await expect(
      withOneFreeConnection(() => updateStudyReminder({ emailOn: true, locale: "en" })),
    ).resolves.toMatchObject({ reminder: { email: { on: true }, time: "19:00" } });
  });

  it("refuses a time off the quarter hour", async () => {
    const user = await accountLearner();

    await expect(updateStudyReminder({ locale: "en", time: "19:10" })).resolves.toStrictEqual({
      status: "timeNotOnQuarterHour",
    });

    await expect(
      db.$count(tables.studyReminders, eq(tables.studyReminders.userId, user.id)),
    ).resolves.toBe(0);
  });

  it("returns null without a session", async () => {
    mockSession(null);

    await expect(getStudyReminder()).resolves.toBeNull();
  });

  it("changes only the fields sent and stamps when a channel turns on", async () => {
    const user = await accountLearner();

    const first = await updateStudyReminder({ locale: "pt", time: "21:15" });

    expect(first).toMatchObject({
      reminder: { email: { on: false }, time: "21:15", timeZone: "UTC" },
      status: "updated",
    });

    const before = foundRow(
      await db.query.studyReminders.findFirst({ where: { userId: user.id } }),
    );

    expect(before).toMatchObject({ enabledAt: null, locale: "pt", time: "21:15" });

    await expect(updateStudyReminder({ emailOn: true, locale: "en" })).resolves.toMatchObject({
      reminder: { email: { address: user.email, on: true }, time: "21:15" },
    });

    const after = foundRow(await db.query.studyReminders.findFirst({ where: { userId: user.id } }));

    expect(after).toMatchObject({ emailOn: true, locale: "en", time: "21:15" });
    expect(after.enabledAt).toBeInstanceOf(Date);
  });

  it("keeps a guest's email reminder for their account, and needs a selected phone for push", async () => {
    const guest = await userFixture();
    await signIn({ isAnonymous: true, user: guest });

    await expect(
      updateStudyReminder({ emailOn: true, locale: "en", time: "12:15" }),
    ).resolves.toMatchObject({
      reminder: { email: { address: null, on: false }, time: "12:15" },
      status: "updated",
    });

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: guest.id } }),
    ).resolves.toMatchObject({ emailOn: true, enabledAt: expect.any(Date), time: "12:15" });

    await expect(updateStudyReminder({ locale: "en", pushOn: true })).resolves.toStrictEqual({
      status: "phoneRequired",
    });

    await selectStudyReminderPhone(phone());

    await expect(updateStudyReminder({ locale: "en", pushOn: true })).resolves.toMatchObject({
      reminder: { email: { address: null, on: false }, push: { on: true } },
      status: "updated",
    });
  });

  it("keeps the language the learner switched to when a device in another language saves", async () => {
    const user = await accountLearner();
    const device = phone();
    await selectStudyReminderPhone(device);
    await updateStudyReminder({ locale: "en", pushOn: true });
    await setMessageLanguage({ locale: "pt" });

    await selectStudyReminderPhone({ ...device, token: `token-${randomUUID()}` });
    await updateStudyReminder({ locale: "en", time: "08:15" });

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ locale: "pt", pushOn: true, time: "08:15" });
  });

  it("goes quiet after 7 days without study, and studying wakes it", async () => {
    const user = await accountLearner();

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-01T12:00:00Z"));
    await updateStudyReminder({ emailOn: true, locale: "en" });

    vi.setSystemTime(new Date("2026-10-08T12:00:00Z"));

    await expect(getStudyReminder()).resolves.toMatchObject({ quiet: false });

    vi.setSystemTime(new Date("2026-10-09T12:00:00Z"));

    await expect(getStudyReminder()).resolves.toMatchObject({ quiet: true });

    await dailyProgressFixtureMany([
      { date: new Date("2026-10-09T00:00:00Z"), lessonsCompleted: 1, userId: user.id },
    ]);

    await expect(getStudyReminder()).resolves.toMatchObject({ quiet: false });
  });

  it.each(["deleted", "expired"] as const)(
    "turning push back on restarts the 7 quiet days after the phone's session is %s",
    async (state) => {
      const user = await userFixture();
      const device = phone();

      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2026-10-01T12:00:00Z"));
      const first = await signIn({ user });
      await selectStudyReminderPhone(device);
      await updateStudyReminder({ locale: "en", pushOn: true });

      await endSession(first.id, state);

      vi.setSystemTime(new Date("2026-11-07T12:00:00Z"));
      await signIn({ user });

      await expect(updateStudyReminder({ locale: "en", pushOn: true })).resolves.toStrictEqual({
        status: "phoneRequired",
      });

      await selectStudyReminderPhone(device);

      await expect(updateStudyReminder({ locale: "en", pushOn: true })).resolves.toMatchObject({
        reminder: { push: { on: true }, quiet: false },
        status: "updated",
      });

      await expect(readEnabledAt(user.id)).resolves.toStrictEqual(new Date("2026-11-07T12:00:00Z"));

      vi.setSystemTime(new Date("2026-11-15T12:00:00Z"));

      await expect(selectStudyReminderPhone(phone())).resolves.toMatchObject({
        reminder: { quiet: true },
      });

      await expect(readEnabledAt(user.id)).resolves.toStrictEqual(new Date("2026-11-07T12:00:00Z"));
    },
  );
});

describe(getStudyReminderForAdmin, () => {
  it("shows an admin what the learner's Settings show", async () => {
    const user = await accountLearner();
    const device = phone();
    await selectStudyReminderPhone(device);
    await updateStudyReminder({ locale: "en", pushOn: true, time: "08:15" });
    const learnerView = await getStudyReminder();

    const admin = await userFixture({ role: "admin" });
    mockAdminSession(admin.id);

    await expect(getStudyReminderForAdmin(user.id)).resolves.toStrictEqual(learnerView);

    expect(learnerView).toMatchObject({
      push: { on: true, phone: { label: device.label, platform: "ios" } },
      time: "08:15",
    });
  });

  it("shows nothing to someone who isn't an admin", async () => {
    const [learner, someoneElse] = await Promise.all([userFixture(), userFixture()]);
    mockSession(someoneElse.id);

    await expect(getStudyReminderForAdmin(learner.id)).resolves.toBeNull();
  });
});

describe("study reminder offer", () => {
  it("is claimed once, creating the row", async () => {
    const user = await accountLearner();

    await expect(claimStudyReminderOffer({ locale: "ko" })).resolves.toStrictEqual({
      claimed: true,
      status: "ready",
    });

    await expect(claimStudyReminderOffer({ locale: "ko" })).resolves.toStrictEqual({
      claimed: false,
      status: "ready",
    });

    const reminder = foundRow(
      await db.query.studyReminders.findFirst({ where: { userId: user.id } }),
    );

    expect(reminder).toMatchObject({ emailOn: false, locale: "ko", pushOn: false, time: "19:00" });
    expect(reminder.offeredAt).toBeInstanceOf(Date);
  });

  it("lets only one of two concurrent claims win", async () => {
    await accountLearner();

    const results = await Promise.all([
      claimStudyReminderOffer({ locale: "en" }),
      claimStudyReminderOffer({ locale: "en" }),
    ]);

    expect(results.filter((result) => "claimed" in result && result.claimed)).toHaveLength(1);
  });
});

describe("study reminder phone", () => {
  it("moves a device from the account that had it, keeping push on for its new owner", async () => {
    const [previous, current] = await Promise.all([userFixture(), userFixture()]);
    const device = phone();

    await signIn({ user: previous });
    await selectStudyReminderPhone(device);
    await updateStudyReminder({ locale: "en", pushOn: true });

    await signIn({ user: current });

    await expect(
      selectStudyReminderPhone({ ...device, label: "Shared iPad" }),
    ).resolves.toMatchObject({
      reminder: { push: { on: false, phone: { label: "Shared iPad", token: device.token } } },
    });

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: previous.id } }).then(foundRow),
    ).resolves.toMatchObject({ pushLabel: null, pushOn: false, pushToken: null });
  });

  it.each(["deleted", "expired"] as const)(
    "hides a phone with a %s session until a new session selects it",
    async (state) => {
      const user = await userFixture();
      const session = await signIn({ user });
      const device = phone();
      await selectStudyReminderPhone(device);
      await updateStudyReminder({ locale: "en", pushOn: true });

      await endSession(session.id, state);

      await expect(
        db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ pushSessionId: state === "deleted" ? null : session.id });

      const nextSession = await signIn({ user });

      await expect(getStudyReminder()).resolves.toMatchObject({ push: { on: false, phone: null } });

      await expect(updateStudyReminder({ locale: "en", pushOn: true })).resolves.toStrictEqual({
        status: "phoneRequired",
      });

      await expect(selectStudyReminderPhone(device)).resolves.toMatchObject({
        reminder: { push: { on: true, phone: { token: device.token } } },
      });

      await expect(
        db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
      ).resolves.toMatchObject({ pushSessionId: nextSession.id });
    },
  );
});

describe("study reminder email unsubscribe", () => {
  it("turns only email off, as often as it's used", async () => {
    const user = await accountLearner();

    await selectStudyReminderPhone(phone());
    await updateStudyReminder({ emailOn: true, locale: "en", pushOn: true });

    const token = signStudyReminderUnsubscribeToken(user.id);

    await expect(turnOffStudyReminderEmail(token)).resolves.toBe("off");
    await expect(turnOffStudyReminderEmail(token)).resolves.toBe("off");

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ emailOn: false, pushOn: true });
  });

  it("refuses a token that wasn't signed for that account", async () => {
    const [user, other] = await Promise.all([accountLearner(), userFixture()]);
    await updateStudyReminder({ emailOn: true, locale: "en" });

    const [, signature] = signStudyReminderUnsubscribeToken(other.id).split(".");

    await expect(turnOffStudyReminderEmail(`${user.id}.${signature}`)).resolves.toBe("invalid");
    await expect(turnOffStudyReminderEmail(user.id)).resolves.toBe("invalid");
    await expect(turnOffStudyReminderEmail("not-a-token")).resolves.toBe("invalid");

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ emailOn: true });
  });
});
