import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import {
  attemptFixture,
  learnerSkillFixture,
  mistakeFixture,
} from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getStudiedWeeklyRecap, getWeeklyRecap } from "./get-weekly-recap";

const MONDAY = new Date("2026-10-12T00:00:00Z");
const TUESDAY = new Date("2026-10-13T00:00:00Z");
const LAST_WEDNESDAY = new Date("2026-10-07T00:00:00Z");

async function learnerWithGoals() {
  const user = await userFixture();
  mockSession(user.id);

  const [goal, other] = await Promise.all([
    goalFixture({ timezone: "UTC", userId: user.id }),
    goalFixture({ timezone: "UTC", userId: user.id }),
  ]);

  await planFixture({ goalId: goal.id });
  return { goal, other, user };
}

describe(getWeeklyRecap, () => {
  afterEach(() => vi.useRealTimers());

  it("counts the challenges won by the week's end, never a later win, for the week's medal", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const win = (earnedAt: string, key = `trapHunter:${crypto.randomUUID()}`) =>
      milestoneFixture({ earnedAt: new Date(earnedAt), key, userId: user.id });

    await Promise.all([
      win("2026-10-01T12:00:00Z"),
      win("2026-10-14T12:00:00Z"),
      win("2026-10-18T23:59:00Z"),
      win("2026-10-19T00:00:00Z"),
      win("2026-10-14T12:00:00Z", `other-badge-${crypto.randomUUID()}`),
    ]);

    const result = await getWeeklyRecap({ timeZone: "UTC", weekStart: "2026-10-12" });

    if (result.status !== "ready") {
      throw new Error(result.status);
    }

    expect(result.recap.challengeWins).toBe(3);
  });

  it("counts only what was studied in the goal, and everything without one", async () => {
    const { goal, other, user } = await learnerWithGoals();

    const study = (goalId: string, localDate: Date, seconds: number, correctAnswers: number) =>
      learningEventFixture({ correctAnswers, goalId, localDate, seconds, userId: user.id });

    await Promise.all([
      study(goal.id, LAST_WEDNESDAY, 300, 2),
      study(goal.id, MONDAY, 600, 4),
      study(other.id, MONDAY, 1200, 7),
      study(other.id, TUESDAY, 900, 5),
    ]);

    await expect(
      getWeeklyRecap({ goalId: goal.id, weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({
      recap: {
        comparison: { days: 0, minutes: 5, questions: 2 },
        week: { averageMinutes: 10, daysStudied: [MONDAY], minutes: 10, questions: 4 },
      },
    });

    await expect(
      getWeeklyRecap({ goalId: other.id, weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({
      recap: {
        lastWeek: { daysStudied: [], minutes: 0, questions: 0 },
        week: { daysStudied: [MONDAY, TUESDAY], minutes: 35, questions: 12 },
      },
    });

    await expect(
      getWeeklyRecap({ timeZone: "UTC", weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({
      recap: { week: { daysStudied: [MONDAY, TUESDAY], minutes: 45, questions: 16 } },
    });
  });

  it("keeps another goal's topics, reviews, fixes and wins out of a goal's week", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const [studied, fresh] = await Promise.all([
      goalFixture({ timezone: "UTC", userId: user.id }),
      goalFixture({ timezone: "UTC", userId: user.id }),
    ]);

    const [skill, otherSkill] = await Promise.all([skillFixture(), skillFixture()]);

    const [{ items }] = await Promise.all([
      planFixture({
        goalId: studied.id,
        graph: { skills: plannedSkills([skill]) },
        items: [{ kind: "boss", skillId: skill.id }],
      }),
      planFixture({ goalId: fresh.id, graph: { skills: plannedSkills([otherSkill]) } }),
    ]);

    const at = new Date("2026-10-13T12:00:00Z");
    const badgeKey = `trapHunter:${items[0]?.id}`;

    const answer = (day: number, isCorrect: boolean) =>
      attemptFixture({
        answeredAt: new Date(`2026-10-${day}T12:00:00Z`),
        isCorrect,
        skillId: skill.id,
        userId: user.id,
      });

    await Promise.all([
      answer(12, false),
      answer(13, true),
      answer(14, true),
      learnerSkillFixture({ createdAt: at, reps: 1, skillId: skill.id, userId: user.id }),
      learningEventFixture({
        correctAnswers: 3,
        endedAt: at,
        goalId: studied.id,
        kind: "review",
        lessonKind: "capsule",
        userId: user.id,
      }),
      milestoneFixture({ earnedAt: at, key: badgeKey, userId: user.id }),
      mistakeFixture({ fixedAt: at, skillId: skill.id, status: "fixed", userId: user.id }),
    ]);

    const all = {
      badges: [{ key: badgeKey }],
      buddyAte: { fixes: 1, newIdeas: 1, reviews: 3 },
      turnaround: { name: skill.name },
    };

    await expect(
      getWeeklyRecap({ goalId: studied.id, weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({ recap: all });

    await expect(
      getWeeklyRecap({ goalId: fresh.id, weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({
      recap: {
        badges: [],
        buddyAte: { fixes: 0, newIdeas: 0, reviews: 0 },
        turnaround: null,
        week: { daysStudied: [], minutes: 0, questions: 0 },
      },
    });

    await expect(
      getWeeklyRecap({ timeZone: "UTC", weekStart: "2026-10-12" }),
    ).resolves.toMatchObject({ recap: all });
  });

  it("marks a day studied by what was finished on it, with nothing planned, hit or missed", async () => {
    const { goal, user } = await learnerWithGoals();

    await learningEventFixture({ goalId: goal.id, localDate: MONDAY, userId: user.id });

    const { result, writes } = await countDatabaseStatements(() =>
      getStudiedWeeklyRecap({ goalId: goal.id, weekStart: "2026-10-12" }),
    );

    const days = result.status === "ready" ? result.recap.days : [];

    expect(writes).toBe(0);
    expect(days).toHaveLength(7);
    expect(days[0]).toStrictEqual({ date: MONDAY, studied: true });
    expect(days[1]).toStrictEqual({ date: TUESDAY, studied: false });
    expect(days.filter((day) => day.studied)).toHaveLength(1);
  });

  it("starts on the last finished week only when the learner studied before this one", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-20T12:00:00Z"));
    const { goal, user } = await learnerWithGoals();

    await expect(getWeeklyRecap({ goalId: goal.id })).resolves.toMatchObject({
      recap: { weekStart: new Date("2026-10-19T00:00:00Z") },
    });

    await learningEventFixture({ goalId: goal.id, localDate: MONDAY, userId: user.id });

    await expect(getWeeklyRecap({ goalId: goal.id })).resolves.toMatchObject({
      recap: { ready: true, weekStart: MONDAY },
    });
  });
});
