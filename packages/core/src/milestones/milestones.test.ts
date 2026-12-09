import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { dailyProgressFixtureMany, userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { awardMilestones } from "./award-milestones";
import { getBuddyStatus } from "./get-buddy-status";
import { getWeeklyRecap } from "./get-weekly-recap";
import { listCurrentUserMilestones, markMilestoneShown } from "./list-milestones";

const SUNDAY = new Date("2026-10-04T18:00:00Z");
const MONDAY = new Date("2026-09-28T00:00:00Z");

function weekDay(offset: number, hour = 10) {
  return new Date(MONDAY.getTime() + offset * 86_400_000 + hour * 3_600_000);
}

describe(awardMilestones, () => {
  it("awards glasses from the ledger and belts crossed now, each once", async () => {
    const user = await userFixture();

    await Promise.all([
      learningProfileFixture({ buddyKind: "zu", userId: user.id }),
      learningEventFixture({
        correctAnswers: 8,
        incorrectAnswers: 2,
        kind: "checkpoint",
        lessonKind: "boss",
        userId: user.id,
      }),
      learningEventFixture({
        correctAnswers: 3,
        incorrectAnswers: 7,
        kind: "checkpoint",
        lessonKind: "boss",
        userId: user.id,
      }),
    ]);

    const first = await awardMilestones({
      brainPower: { after: 7600, before: 7400 },
      userId: user.id,
    });

    expect(
      first
        .map((milestone) => `${milestone.kind}:${milestone.key}`)
        .toSorted((a, b) => a.localeCompare(b)),
    ).toStrictEqual(["belt:orange", "buddyStage:young", "glasses:star"]);

    await expect(
      awardMilestones({ brainPower: { after: 7600, before: 7400 }, userId: user.id }),
    ).resolves.toStrictEqual([]);
  });
});

describe(listCurrentUserMilestones, () => {
  it("lets a signed-in learner preview Diamond until a goal opens the buddy tutor", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const withoutGoal = await listCurrentUserMilestones();

    expect(withoutGoal).toMatchObject({ milestones: { next: null }, status: "ready" });

    expect(
      withoutGoal.status === "ready" &&
        withoutGoal.milestones.glasses.find(({ glasses }) => glasses === "diamond"),
    ).toStrictEqual({ glasses: "diamond", owned: false });

    await goalFixture({ userId: user.id });

    await expect(listCurrentUserMilestones()).resolves.toMatchObject({
      milestones: {
        glasses: expect.arrayContaining([
          { glasses: "diamond", opens: { kind: "buddy" }, owned: false },
        ]),
        next: "diamond",
      },
      status: "ready",
    });
  });

  it("lists glasses with progress and the one ceremony to show, which shows only once", async () => {
    const user = await userFixture();

    const [badge, stage] = await Promise.all([
      milestoneFixture({ kind: "badge", userId: user.id }),
      milestoneFixture({ key: "young", kind: "buddyStage", userId: user.id }),
      milestoneFixture({ key: "diamond", kind: "glasses", shownAt: new Date(), userId: user.id }),
      learningEventFixture({
        correctAnswers: 9,
        incorrectAnswers: 1,
        kind: "checkpoint",
        lessonKind: "boss",
        userId: user.id,
      }),
      ...Array.from({ length: 3 }, () =>
        learningEventFixture({ kind: "review", lessonKind: "capsule", userId: user.id }),
      ),
    ]);

    mockSession(user.id);
    const listed = await listCurrentUserMilestones();

    expect(listed.status === "ready" && listed.milestones.ceremony?.id).toBe(stage.id);

    expect(listed).toMatchObject({
      milestones: {
        glasses: expect.arrayContaining([
          expect.objectContaining({ glasses: "diamond", owned: true }),
        ]),
        next: null,
        trophy: null,
        worn: "round",
      },
      status: "ready",
    });

    expect(
      listed.status === "ready" &&
        listed.milestones.glasses.find((glasses) => glasses.glasses === "retro"),
    ).toStrictEqual({ current: 3, glasses: "retro", owned: false, target: 50 });

    await expect(markMilestoneShown(stage.id)).resolves.toMatchObject({
      milestone: { id: stage.id },
      status: "ready",
    });

    const after = await listCurrentUserMilestones();

    expect(after.status === "ready" && after.milestones.ceremony).toBeNull();

    const stranger = await userFixture();
    mockSession(stranger.id);

    await expect(markMilestoneShown(badge.id)).resolves.toStrictEqual({ status: "notFound" });
  });
});

describe(getWeeklyRecap, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(SUNDAY);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("tells the week against the learner's own last week, with its biggest turnaround", async () => {
    const user = await userFixture();
    const skill = await skillFixture({ name: "Proportions" });

    await Promise.all([
      dailyProgressFixtureMany([
        {
          correctAnswers: 20,
          date: weekDay(0, 0),
          incorrectAnswers: 5,
          timeSpentSeconds: 2700,
          userId: user.id,
        },
        {
          correctAnswers: 10,
          date: weekDay(2, 0),
          incorrectAnswers: 2,
          timeSpentSeconds: 1500,
          userId: user.id,
        },
        {
          correctAnswers: 5,
          date: weekDay(-3, 0),
          incorrectAnswers: 5,
          timeSpentSeconds: 1800,
          userId: user.id,
        },
      ]),
      learnerSkillFixture({
        recallDays: 3,
        reps: 5,
        skillId: skill.id,
        state: "mastered",
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(0),
        isCorrect: false,
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(0, 11),
        isCorrect: true,
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(0, 12),
        isCorrect: false,
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(2),
        isCorrect: true,
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(5),
        isCorrect: true,
        skillId: skill.id,
        userId: user.id,
      }),
      milestoneFixture({ earnedAt: weekDay(3), key: "trapHunter:boss", userId: user.id }),
      mistakeFixture({ fixedAt: weekDay(4), status: "fixed", userId: user.id }),
    ]);

    mockSession(user.id);
    const result = await getWeeklyRecap({ timeZone: "UTC" });

    if (result.status !== "ready") {
      throw new Error("Expected a recap");
    }

    expect(result.recap).toMatchObject({
      buddyAte: { fixes: 1 },
      comparison: { days: 1, minutes: 40, questions: 27 },
      ready: true,
      week: { averageMinutes: 35, minutes: 70, questions: 37 },
      weekEnd: new Date("2026-10-04T00:00:00Z"),
      weekStart: MONDAY,
    });

    expect(result.recap.turnaround).toMatchObject({
      name: "Proportions",
      reason: "gold",
      rememberedOn: [new Date("2026-09-30T00:00:00Z"), new Date("2026-10-03T00:00:00Z")],
      to: 1,
    });

    expect(result.recap.badges.map((badge) => badge.key)).toStrictEqual(["trapHunter:boss"]);
  });

  it("counts the week's answers from a zone far ahead of UTC", async () => {
    const user = await userFixture();
    const skill = await skillFixture({ name: "Proportions" });
    const mondayMorningAhead = new Date("2026-09-27T10:30:00Z");

    await Promise.all([
      dailyProgressFixtureMany([
        { correctAnswers: 2, date: weekDay(0, 0), timeSpentSeconds: 600, userId: user.id },
      ]),
      attemptFixture({
        answeredAt: mondayMorningAhead,
        isCorrect: false,
        localDate: MONDAY,
        skillId: skill.id,
        userId: user.id,
      }),
      attemptFixture({
        answeredAt: weekDay(3),
        isCorrect: true,
        skillId: skill.id,
        userId: user.id,
      }),
    ]);

    mockSession(user.id);
    const result = await getWeeklyRecap({ timeZone: "UTC" });

    expect(result.status === "ready" && result.recap.turnaround).toMatchObject({
      from: 0,
      name: "Proportions",
      to: 1,
    });
  });

  it("keeps showing the last finished week until the current one ends", async () => {
    const user = await userFixture();

    await dailyProgressFixtureMany([
      { correctAnswers: 4, date: weekDay(1, 0), timeSpentSeconds: 600, userId: user.id },
      { correctAnswers: 2, date: weekDay(8, 0), timeSpentSeconds: 300, userId: user.id },
    ]);

    vi.setSystemTime(weekDay(9, 18));
    mockSession(user.id);
    const result = await getWeeklyRecap({ timeZone: "UTC" });

    expect(result).toMatchObject({
      recap: { ready: true, week: { minutes: 10, questions: 4 }, weekStart: MONDAY },
      status: "ready",
    });
  });

  it("waits for Sunday when the learner hasn't finished a week yet", async () => {
    const user = await userFixture();
    const thisMonday = weekDay(7, 0);

    await dailyProgressFixtureMany([
      { correctAnswers: 2, date: weekDay(8, 0), timeSpentSeconds: 300, userId: user.id },
    ]);

    vi.setSystemTime(weekDay(9, 18));
    mockSession(user.id);
    const result = await getWeeklyRecap({ timeZone: "UTC" });

    expect(result).toMatchObject({
      recap: { ready: false, weekStart: thisMonday },
      status: "ready",
    });
  });
});

async function energyOf() {
  const result = await getBuddyStatus({ timeZone: "UTC" });
  return result.status === "ready" ? result.buddy.energy : null;
}

describe(getBuddyStatus, () => {
  it("shows the buddy's Energy, how far the next stage is and the glasses", async () => {
    freezeClock();

    const user = await userFixture();

    await Promise.all([
      learningProfileFixture({ buddyKind: "zu", buddyName: "Zu", userId: user.id }),
      userProgressFixture({ currentEnergy: 12, totalBrainPower: 4550n, userId: user.id }),
      dailyProgressFixtureMany([
        { date: new Date("2026-09-01T00:00:00Z"), timeSpentSeconds: 600, userId: user.id },
      ]),
    ]);

    mockSession(user.id);
    const result = await getBuddyStatus({ timeZone: "UTC" });

    expect(result).toMatchObject({
      buddy: {
        belt: { color: "yellow", level: 5, totalBrainPower: 4550 },
        buddy: { glasses: "round", kind: "zu", name: "Zu", picked: true },
        energy: { current: 12, state: "napping", studiedToday: false },
        nextStage: { belt: "orange", brainPowerToGo: 2950, stage: "young" },
        stage: "baby",
      },
      status: "ready",
    });

    await prisma.dailyProgress.create({
      data: {
        date: new Date(new Date().toISOString().slice(0, 10)),
        dayOfWeek: 0,
        timeSpentSeconds: 300,
        userId: user.id,
      },
    });

    const awake = await getBuddyStatus({ timeZone: "UTC" });

    expect(awake.status === "ready" && awake.buddy.energy.state).toBe("awake");
  });

  it("shows Energy from the learner's first lesson, with nothing to show before it", async () => {
    freezeClock();

    const user = await userFixture();
    const today = new Date(new Date().toISOString().slice(0, 10));

    await Promise.all([
      learningProfileFixture({ buddyKind: "zu", userId: user.id }),
      userProgressFixture({ currentEnergy: 0, totalBrainPower: 0n, userId: user.id }),
    ]);

    mockSession(user.id);

    await expect(energyOf()).resolves.toStrictEqual({
      current: null,
      state: "awake",
      studiedToday: false,
    });

    await Promise.all([
      userProgressFixture({ currentEnergy: 2, totalBrainPower: 30n, userId: user.id }),
      dailyProgressFixtureMany([{ date: today, timeSpentSeconds: 300, userId: user.id }]),
    ]);

    await expect(energyOf()).resolves.toStrictEqual({
      current: 2,
      state: "awake",
      studiedToday: true,
    });
  });

  it("reads today's missions from the active goal's session, never building one", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ timezone: "UTC", userId: user.id });
    await learningProfileFixture({ activeGoalId: goal.id, buddyKind: "zu", userId: user.id });
    mockSession(user.id);

    const before = await getBuddyStatus({ timeZone: "UTC" });

    expect(before.status === "ready" && before.buddy.today).toBeNull();
    await expect(prisma.studySession.count({ where: { userId: user.id } })).resolves.toBe(0);

    const session = await studySessionFixture({
      goalId: goal.id,
      missions: {
        picks: [{ anchor: { blockKind: "learn" }, kind: "somethingNew", total: 1 }],
        version: 1,
      },
      userId: user.id,
    });

    await studySessionBlockFixture({
      kind: "learn",
      position: 0,
      sessionId: session.id,
      status: "completed",
    });

    const after = await getBuddyStatus({ timeZone: "UTC" });

    expect(after).toMatchObject({
      buddy: {
        today: {
          fullMeal: { bonus: 50, earned: false },
          goalId: goal.id,
          localDate: session.localDate.toISOString().slice(0, 10),
          missions: [{ kind: "somethingNew", status: "done" }],
        },
      },
      status: "ready",
    });
  });
});
