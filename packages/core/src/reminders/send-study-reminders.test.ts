import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import fixtures from "../../fixtures/goal-next.json";
import { freezeClock } from "../_test-utils/frozen-clock";
import { withOneFreeConnection } from "../_test-utils/one-free-connection";
import { loadGoalNext } from "../sets/_utils/load-goal-next";
import { goalNextSchema } from "../sets/set-contract";
import { turnOffStudyReminderEmail } from "./email-unsubscribe";
import {
  claimStudyReminder,
  listDueStudyReminders,
  readStudyReminderDelivery,
} from "./send-study-reminders";

// Each state of what comes next is its own contract fixture; building one is the sets' own test.
vi.mock("../sets/_utils/load-goal-next");

function readNext(state: keyof typeof fixtures) {
  return goalNextSchema.parse(fixtures[state]);
}

const TODAY = new Date("2026-10-07T00:00:00Z");
const YESTERDAY = new Date("2026-10-06T00:00:00Z");
const AT_SEVEN_TEN = new Date("2026-10-07T19:10:00Z");
const GOAL_CREATED_AT = new Date("2026-10-01T12:00:00Z");

/** Today's claim for a 19:00 reminder in UTC. */
const CLAIM = { endsAt: new Date("2026-10-07T20:00:00Z"), localDate: TODAY };

async function learnerWithReminder({
  pushToken,
  time = "19:00",
  timezone = "UTC",
}: { pushToken?: string; time?: string; timezone?: string } = {}) {
  vi.mocked(loadGoalNext).mockResolvedValue(readNext("first-set"));
  const user = await userFixture();

  const pushSession = pushToken
    ? await prisma.session.create({
        data: { expiresAt: new Date("2099-01-01"), token: randomUUID(), userId: user.id },
      })
    : null;

  const goal = await goalFixture({
    createdAt: GOAL_CREATED_AT,
    timezone,
    title: "Italian",
    userId: user.id,
  });

  await Promise.all([
    planFixture({ goalId: goal.id }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    prisma.studyReminder.create({
      data: {
        emailOn: true,
        enabledAt: new Date(AT_SEVEN_TEN.getTime() - 24 * 60 * MS_PER_MINUTE),
        locale: "pt",
        ...(pushToken && {
          pushLabel: "Phone",
          pushOn: true,
          pushPlatform: "android" as const,
          pushSessionId: pushSession?.id,
          pushToken,
        }),
        time,
        userId: user.id,
      },
    }),
  ]);

  return { goal, pushSession, user };
}

describe("claiming a study reminder", () => {
  it("claims a due learner's day once and marks it processed", async () => {
    const { user } = await learnerWithReminder();

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toStrictEqual(
      { ...CLAIM, status: "claimed" },
    );

    await expect(claimStudyReminder({ now: AT_SEVEN_TEN, userId: user.id })).resolves.toMatchObject(
      { status: "notDue" },
    );

    await expect(
      prisma.studyReminder.findUniqueOrThrow({ where: { userId: user.id } }),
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
      prisma.plan.update({
        data: { settings: { weekdayMinutes: [0, 0, 0, 0, 0, 0, 0] } },
        where: { goalId: everyDay.goal.id },
      }),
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
    const { user } = await learnerWithReminder();
    vi.mocked(loadGoalNext).mockResolvedValue(readNext("finished"));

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
      prisma.studyReminder.findUniqueOrThrow({ where: { userId: user.id } }),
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

    await prisma.studyReminder.update({
      data: { processedOn: TODAY },
      where: { userId: processed.user.id },
    });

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
      await prisma.studyReminder.update({ data: { emailOn: false }, where: { userId: user.id } });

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
        await prisma.session.delete({ where: { id: pushSession!.id } });
      } else if (state === "expired") {
        await prisma.session.update({
          data: { expiresAt: AT_SEVEN_TEN },
          where: { id: pushSession!.id },
        });
      } else {
        await prisma.studyReminder.update({
          data: { pushSessionId: null },
          where: { userId: user.id },
        });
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

      await prisma.studyReminder.update({ data: { emailOn: true }, where: { userId: user.id } });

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
        next: { kind: "lesson", minutes: 5, title: "What you own when you buy a share" },
        otherGoals: 0,
        situation: "next",
      },
    });

    await expect(
      turnOffStudyReminderEmail(delivery?.channel === "email" ? delivery.unsubscribeToken : ""),
    ).resolves.toBe("off");
  });

  it.each([
    { kind: "lesson", situation: "continue", state: "lesson-under-way" },
    { kind: "review", situation: "next", state: "review-next" },
    { kind: "mock", situation: "exam", state: "mock-next" },
  ] as const)("says $state is $situation", async ({ kind, situation, state }) => {
    const { goal, user } = await learnerWithReminder();

    const other = await goalFixture({
      createdAt: new Date("2026-09-01T12:00:00Z"),
      userId: user.id,
    });

    await planFixture({ goalId: other.id });
    vi.mocked(loadGoalNext).mockResolvedValue(readNext(state));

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
