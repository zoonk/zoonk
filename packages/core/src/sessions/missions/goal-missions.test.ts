import { type Goal, prisma } from "@zoonk/db";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { createLessonQuestion } from "../../lesson-questions/create-lesson-question";
import { pathGoalFixture, pick } from "../../stops/_test-utils/path-goal";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { type MissionKind } from "./catalog";
import { loadGoalMissions, loadMissionDocument } from "./goal-missions";
import { settleMissions } from "./settle-missions";

const TIME_ZONE = "America/Sao_Paulo";
const NOON = new Date("2026-12-10T15:00:00Z");
const TODAY = new Date("2026-12-10T00:00:00Z");
const TOMORROW = new Date("2026-12-11T00:00:00Z");

function offeredLately(kinds: readonly MissionKind[]) {
  return {
    picks: kinds.map((kind) => ({ anchor: {}, kind, total: 1 })),
    source: "path",
    version: 1,
  };
}

async function learner() {
  const fixture = await pathGoalFixture({
    chapters: [{ lessons: 9, title: "Share prices" }],
    goal: { timezone: TIME_ZONE },
  });

  const { skills, user } = fixture;
  const skill = pick(skills, 1);
  const item = await prisma.item.findFirstOrThrow({ where: { skillId: skill.id } });
  const yesterday = new Date(Date.now() - 86_400_000);

  // The goal's Review comes only once one of its lessons is finished.
  const lastWeek = new Date(new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10));

  // Offered lately, so the buddy's turn comes next.
  const earlier = await studySessionFixture({
    goalId: fixture.goal.id,
    localDate: lastWeek,
    missions: offeredLately(["practice", "weakSpot", "pronunciation", "call"]),
    userId: user.id,
  });

  await studySessionBlockFixture({
    completedAt: lastWeek,
    finishedOn: lastWeek,
    kind: "learn",
    sessionId: earlier.id,
    status: "completed",
  });

  await mistakeFixture({
    createdAt: yesterday,
    itemId: item.id,
    missedAt: yesterday,
    skillId: skill.id,
    userId: user.id,
  });

  return { ...fixture, earlier };
}

async function readNext(goal: Goal) {
  const next = await loadGoalNext({ goal, now: new Date() });

  if (next?.status !== "study") {
    throw new Error("Expected the goal's next block");
  }

  return next;
}

async function saveDay({ goal, localDate = TODAY }: { goal: Goal; localDate?: Date }) {
  const missions = await loadMissionDocument({ goal, next: await readNext(goal), now: new Date() });
  return studySessionFixture({ goalId: goal.id, localDate, missions, userId: goal.userId });
}

function finishedReview({ finishedOn, sessionId }: { finishedOn: Date; sessionId: string }) {
  return studySessionBlockFixture({
    completedAt: new Date(),
    finishedOn,
    kind: "review",
    sessionId,
    status: "completed",
  });
}

async function read(goal: Goal) {
  const missions = await loadGoalMissions({ goal, next: await readNext(goal), now: new Date() });
  return missions.map(({ kind, status }) => `${kind}: ${status}`);
}

describe("a goal's missions", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(NOON);
  });

  it("are the same before and after the day's record saves them, and reading saves nothing", async () => {
    const { earlier, goal } = await learner();
    const { result: before, writes } = await countDatabaseStatements(() => read(goal));

    expect(writes).toBe(0);

    expect(before).toStrictEqual(["somethingNew: todo", "review: todo", "askBuddy: todo"]);

    await expect(
      prisma.studySession.count({ where: { goalId: goal.id, id: { not: earlier.id } } }),
    ).resolves.toBe(0);

    await saveDay({ goal });

    await expect(read(goal)).resolves.toStrictEqual(before);
  });

  it("complete once with no Brain Power, whatever the finish replays", async () => {
    const { goal, user } = await learner();
    const session = await saveDay({ goal });
    const block = await finishedReview({ finishedOn: TODAY, sessionId: session.id });

    const settle = () =>
      settleMissions({ blockId: block.id, sessionId: session.id, userId: user.id });

    const first = await settle();

    expect(first).toMatchObject({
      blockResult: { completed: ["review"] },
      newlyDone: [{ kind: "review" }],
    });

    await expect(settle()).resolves.toMatchObject({
      blockResult: first.blockResult,
      newlyDone: [],
    });

    await expect(read(goal)).resolves.toContain("review: done");

    await expect(
      prisma.userProgress.findUnique({ where: { userId: user.id } }),
    ).resolves.toBeNull();
  });

  it("count an activity on the day it was finished, not the day its session began", async () => {
    const { goal, user } = await learner();
    const yesterday = await saveDay({ goal });

    vi.setSystemTime(new Date("2026-12-11T03:05:00Z"));
    const record = await saveDay({ goal, localDate: TOMORROW });
    const block = await finishedReview({ finishedOn: TOMORROW, sessionId: yesterday.id });

    await expect(
      settleMissions({ blockId: block.id, sessionId: record.id, userId: user.id }),
    ).resolves.toMatchObject({ newlyDone: [{ kind: "review" }] });

    await expect(
      settleMissions({ sessionId: yesterday.id, userId: user.id }),
    ).resolves.toMatchObject({ newlyDone: [] });
  });

  it("save the day when its first activity is a question to the buddy", async () => {
    // The database's own clock dates a question.
    vi.useRealTimers();
    const { earlier, goal } = await learner();
    const { lesson } = await playableLessonFixture();

    const request = {
      input: {
        context: { kind: "lesson" as const },
        question: "Why does this work?",
        requestId: crypto.randomUUID(),
      },
      target: { kind: "lesson" as const, lessonId: lesson.id },
    };

    const asked = await createLessonQuestion(request);

    expect(asked).toMatchObject({ missionMoment: { completed: ["askBuddy"] }, status: "created" });
    await expect(createLessonQuestion(request)).resolves.toStrictEqual(asked);

    await expect(read(goal)).resolves.toStrictEqual([
      "somethingNew: todo",
      "review: todo",
      "askBuddy: done",
    ]);

    await expect(
      prisma.studySession.findMany({ where: { goalId: goal.id, id: { not: earlier.id } } }),
    ).resolves.toMatchObject([{ localDate: getActivityDay({ finishedAt: new Date(), goal }) }]);
  });
});
