import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  studiedLessonsFixture,
} from "@zoonk/testing/fixtures/goals";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { withOneFreeConnection } from "../_test-utils/one-free-connection";
import { PATH_NOW, pathGoalFixture, pick } from "../stops/_test-utils/path-goal";
import { startStop } from "../stops/start-stop";
import { turnOffStudyReminderEmail } from "./email-unsubscribe";
import {
  claimStudyReminder,
  listDueStudyReminders,
  readStudyReminderDelivery,
} from "./send-study-reminders";

const TODAY = new Date("2026-10-07T00:00:00Z");
const YESTERDAY = new Date("2026-10-06T00:00:00Z");
const AT_SEVEN_TEN = new Date("2026-10-07T19:10:00Z");
const GOAL_CREATED_AT = new Date("2026-10-01T12:00:00Z");

/** Today's claim for a 19:00 reminder in UTC. */
const CLAIM = { endsAt: new Date("2026-10-07T20:00:00Z"), localDate: TODAY };

async function learnerWithReminder({
  exam = false,
  pushToken,
  time = "19:00",
  timezone = "UTC",
}: { exam?: boolean; pushToken?: string; time?: string; timezone?: string } = {}) {
  const blueprint = exam ? await examBlueprintFixture({ name: "Maths" }) : null;

  const fixture = await pathGoalFixture({
    chapters: [{ lessons: 3, title: "What shares are" }],
    goal: {
      createdAt: GOAL_CREATED_AT,
      displayName: "Italian",
      timezone,
      title: "Italian",
      ...(blueprint && {
        examBlueprintId: blueprint.id,
        kind: "exam" as const,
        targetDate: new Date("2026-10-24"),
      }),
    },
  });

  const { user } = fixture;

  const pushSession = pushToken
    ? foundRow(
        await db
          .insert(tables.sessions)
          .values({ expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: user.id })
          .returning(),
      )
    : null;

  await db
    .insert(tables.studyReminders)
    .values({
      emailOn: true,
      enabledAt: new Date(AT_SEVEN_TEN.getTime() - 24 * 60 * MS_PER_MINUTE),
      locale: "pt",
      ...(pushToken && {
        pushLabel: "Phone",
        pushOn: true,
        pushPlatform: "android",
        pushSessionId: pushSession?.id,
        pushToken,
      }),
      time,
      userId: user.id,
    });

  return { ...fixture, pushSession };
}

describe("claiming a study reminder", () => {
  it.each(["2026-10-07", "2026-10-08"])("skips reminders around the %s exam", async (date) => {
    const { goal, user } = await learnerWithReminder({ exam: true });

    await db
      .update(tables.goals)
      .set({ targetDate: new Date(date) })
      .where(eq(tables.goals.id, goal.id));

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toStrictEqual(
      { status: "skipped" },
    );

    await expect(
      readStudyReminderDelivery({
        channel: "email",
        claim: CLAIM,
        now: AT_SEVEN_TEN,
        userId: user.id,
      }),
    ).resolves.toBeNull();
  });

  it("claims a due learner's day once and marks it processed", async () => {
    const { user } = await learnerWithReminder();

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toStrictEqual(
      { ...CLAIM, status: "claimed" },
    );

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toMatchObject(
      { status: "notDue" },
    );

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ processedOn: TODAY });
  });

  it("claims a due day while other requests hold every database connection but one", async () => {
    const { user } = await learnerWithReminder();

    await expect(
      withOneFreeConnection(() => claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })),
    ).resolves.toStrictEqual({ ...CLAIM, status: "claimed" });
  });

  it("lets one of two concurrent claims win", async () => {
    const { user } = await learnerWithReminder();
    const claim = () => claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id });

    const results = await Promise.all([claim(), claim()]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual(["claimed", "notDue"]);
  });

  it("lets one of two concurrent claims win when every write carries the same timestamp", async () => {
    freezeClock();
    const { user } = await learnerWithReminder();
    const claim = () => claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id });

    const results = await Promise.all([claim(), claim()]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual(["claimed", "notDue"]);
  });

  it("waits outside the hour after the reminder's time", async () => {
    const { user } = await learnerWithReminder();

    const early = new Date("2026-10-07T18:59:00Z");
    const late = new Date("2026-10-07T20:00:00Z");

    await expect(claimStudyReminder({ now: early, userId: user.id })).resolves.toMatchObject({
      status: "notDue",
    });

    await expect(claimStudyReminder({ now: late, userId: user.id })).resolves.toMatchObject({
      status: "notDue",
    });
  });

  it("goes out every day, and never on a day the learner already studied", async () => {
    const [everyDay, studied, studiedYesterday] = await Promise.all([
      learnerWithReminder(),
      learnerWithReminder(),
      learnerWithReminder(),
    ]);

    await Promise.all([
      db
        .update(tables.plans)
        .set({ settings: { weekdayMinutes: [0, 0, 0, 0, 0, 0, 0] } })
        .where(eq(tables.plans.goalId, everyDay.goal.id)),
      dailyProgressFixtureMany([
        { date: TODAY, lessonsCompleted: 1, userId: studied.user.id },
        { date: YESTERDAY, lessonsCompleted: 1, userId: studiedYesterday.user.id },
        { date: TODAY, userId: studiedYesterday.user.id },
      ]),
    ]);

    const claim = ({ user }: typeof studied) =>
      claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id });

    await expect(claim(everyDay)).resolves.toMatchObject({ status: "claimed" });
    await expect(claim(studied)).resolves.toMatchObject({ status: "skipped" });
    await expect(claim(studiedYesterday)).resolves.toMatchObject({ status: "claimed" });
  });

  it("skips a day with nothing to start, such as a finished goal's", async () => {
    const { plan, user } = await learnerWithReminder();

    await db
      .update(tables.planItems)
      .set({ status: "done" })
      .where(eq(tables.planItems.planId, plan.id));

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toMatchObject(
      { status: "skipped" },
    );
  });

  it("defers while the learner is studying, without marking the day", async () => {
    const { goal, user } = await learnerWithReminder();

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: TODAY,
      userId: user.id,
    });

    await studySessionBlockFixture({
      estimatedMinutes: 10,
      sessionId: session.id,
      startedAt: new Date(AT_SEVEN_TEN.getTime() - 10 * MS_PER_MINUTE),
    });

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toMatchObject(
      { status: "deferred" },
    );

    await expect(
      db.query.studyReminders.findFirst({ where: { userId: user.id } }).then(foundRow),
    ).resolves.toMatchObject({ processedOn: null });
  });
});

describe("finding due study reminders", () => {
  it("lists rows inside their window in the active goal's zone, and reads unknown zones as UTC", async () => {
    const [due, processed, tokyo, unknownZone] = await Promise.all([
      learnerWithReminder(),
      learnerWithReminder(),
      learnerWithReminder({ timezone: "Asia/Tokyo" }),
      learnerWithReminder({ timezone: "Mars/Olympus_Mons" }),
    ]);

    await db
      .update(tables.studyReminders)
      .set({ processedOn: TODAY })
      .where(eq(tables.studyReminders.userId, processed.user.id));

    const listed = await listDueStudyReminders(AT_SEVEN_TEN);

    expect(listed).toContain(due.user.id);
    expect(listed).toContain(unknownZone.user.id);
    expect(listed).not.toContain(processed.user.id);
    expect(listed).not.toContain(tokyo.user.id);
  });
});

describe("reading a study reminder's delivery", () => {
  it.each(["deleted", "expired", "unbound"] as const)(
    "never lists, claims or delivers push with a %s session",
    async (state) => {
      const { pushSession, user } = await learnerWithReminder({ pushToken: `fid-${randomUUID()}` });

      await db
        .update(tables.studyReminders)
        .set({ emailOn: false })
        .where(eq(tables.studyReminders.userId, user.id));

      expect(pushSession).not.toBeNull();

      await expect(
        readStudyReminderDelivery({
          channel: "push",
          claim: CLAIM,
          now: AT_SEVEN_TEN,
          userId: user.id,
        }),
      ).resolves.toMatchObject({ channel: "push" });

      if (state === "deleted") {
        await db.delete(tables.sessions).where(eq(tables.sessions.id, pushSession!.id));
      } else if (state === "expired") {
        await db
          .update(tables.sessions)
          .set({ expiresAt: AT_SEVEN_TEN })
          .where(eq(tables.sessions.id, pushSession!.id));
      } else {
        await db
          .update(tables.studyReminders)
          .set({ pushSessionId: null })
          .where(eq(tables.studyReminders.userId, user.id));
      }

      await expect(listDueStudyReminders(AT_SEVEN_TEN)).resolves.not.toContain(user.id);

      await expect(
        claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id }),
      ).resolves.toStrictEqual({ status: "notDue" });

      await expect(
        readStudyReminderDelivery({
          channel: "push",
          claim: CLAIM,
          now: AT_SEVEN_TEN,
          userId: user.id,
        }),
      ).resolves.toBeNull();

      await db
        .update(tables.studyReminders)
        .set({ emailOn: true })
        .where(eq(tables.studyReminders.userId, user.id));

      await expect(listDueStudyReminders(AT_SEVEN_TEN)).resolves.toContain(user.id);

      await expect(
        readStudyReminderDelivery({
          channel: "email",
          claim: CLAIM,
          now: AT_SEVEN_TEN,
          userId: user.id,
        }),
      ).resolves.toMatchObject({ channel: "email" });
    },
  );

  it("names what comes next in the goal and the window's end, with a working unsubscribe token", async () => {
    const { goal, user } = await learnerWithReminder();

    const delivery = await readStudyReminderDelivery({
      channel: "email",
      claim: CLAIM,
      now: AT_SEVEN_TEN,
      userId: user.id,
    });

    expect(delivery).toMatchObject({
      address: user.email,
      channel: "email",
      expiresAt: new Date("2026-10-07T20:00:00Z"),
      locale: "pt",
      message: {
        daysToExam: null,
        goalId: goal.id,
        goalTitle: "Italian",
        next: { kind: "lesson", title: "What shares are 1" },
        otherGoals: 0,
        situation: "next",
      },
    });

    await expect(
      turnOffStudyReminderEmail(delivery?.channel === "email" ? delivery.unsubscribeToken : ""),
    ).resolves.toBe("off");
  });

  it.each([
    { kind: "lesson", situation: "continue" },
    { kind: "mock", situation: "exam" },
  ] as const)("names the next $kind when several goals are active", async ({ kind, situation }) => {
    const { goal, lessons, user } = await learnerWithReminder({ exam: kind === "mock" });
    const first = pick(lessons, 0);

    const other = await goalFixture({
      createdAt: new Date("2026-09-01T12:00:00Z"),
      userId: user.id,
    });

    const otherPlan = await planFixture({ goalId: other.id, inputsKey: "stages:reminder" });
    await planItemFixture({ lessonId: first.id, planId: otherPlan.id, titleSnapshot: first.title });

    const startedAt = new Date(AT_SEVEN_TEN.getTime() - 40 * MS_PER_MINUTE);

    if (kind === "lesson") {
      freezeClock();
      vi.setSystemTime(startedAt);

      const started = await startStop({
        goalId: goal.id,
        stopKey: `lesson:${first.id}`,
        timeZone: "UTC",
      });

      if (started.status !== "started") {
        throw new Error(`Expected a lesson to start, got ${started.status}`);
      }
    } else {
      await Promise.all([
        db
          .insert(tables.subscriptions)
          .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" }),
        studiedLessonsFixture({ completedAt: PATH_NOW, count: 15, goalId: goal.id }),
      ]);
    }

    await expect(
      readStudyReminderDelivery({
        channel: "email",
        claim: CLAIM,
        now: AT_SEVEN_TEN,
        userId: user.id,
      }),
    ).resolves.toMatchObject({
      message: { goalId: goal.id, next: { kind }, otherGoals: 1, situation },
    });
  });

  it("reads the selected phone for push, and nothing once the learner studied after the claim", async () => {
    const token = `fid-${randomUUID()}`;
    const { user } = await learnerWithReminder({ pushToken: token });

    const read = () =>
      readStudyReminderDelivery({
        channel: "push",
        claim: CLAIM,
        now: AT_SEVEN_TEN,
        userId: user.id,
      });

    await expect(read()).resolves.toMatchObject({ channel: "push", platform: "android", token });

    await dailyProgressFixtureMany([{ date: TODAY, lessonsCompleted: 1, userId: user.id }]);

    await expect(read()).resolves.toBeNull();
  });

  it("sends nothing once the learner started studying after the claim, as on a retried send", async () => {
    const { goal, user } = await learnerWithReminder();

    const session = await studySessionFixture({
      goalId: goal.id,
      localDate: TODAY,
      userId: user.id,
    });

    await studySessionBlockFixture({
      estimatedMinutes: 10,
      sessionId: session.id,
      startedAt: new Date(AT_SEVEN_TEN.getTime() - MS_PER_MINUTE),
    });

    await expect(
      readStudyReminderDelivery({
        channel: "email",
        claim: CLAIM,
        now: AT_SEVEN_TEN,
        userId: user.id,
      }),
    ).resolves.toBeNull();
  });
});
