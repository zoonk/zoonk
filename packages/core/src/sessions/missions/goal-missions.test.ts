import { type Goal, prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import fixtures from "../../../fixtures/goal-next.json";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mockSession } from "../../_test-utils/mock-session";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { createLessonQuestion } from "../../lesson-questions/create-lesson-question";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { goalNextSchema } from "../../sets/set-contract";
import { loadGoalMissions, loadMissionDocument } from "./goal-missions";
import { settleMissions } from "./settle-missions";

// Each state of what comes next is its own contract fixture; building one is the sets' own test.
vi.mock("../../sets/_utils/load-goal-next");

const TIME_ZONE = "America/Sao_Paulo";
const NOON = new Date("2026-12-10T15:00:00Z");
const TODAY = new Date("2026-12-10T00:00:00Z");
const TOMORROW = new Date("2026-12-11T00:00:00Z");

const NEXT = goalNextSchema.parse(fixtures["review-next"]);

async function learner() {
  const user = await userFixture();
  const goal = await goalFixture({ timezone: TIME_ZONE, userId: user.id });

  await Promise.all([
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
    planFixture({ goalId: goal.id }),
  ]);

  mockSession(user.id);
  return { goal, user };
}

async function saveDay({ goal, localDate = TODAY }: { goal: Goal; localDate?: Date }) {
  const missions = await loadMissionDocument({ goal, next: NEXT, now: new Date() });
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
  const missions = await loadGoalMissions({ goal, next: NEXT, now: new Date() });
  return missions.map(({ kind, status }) => `${kind}: ${status}`);
}

describe("a goal's missions", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(NOON);
    vi.mocked(loadGoalNext).mockResolvedValue(NEXT);
  });

  it("are the same before and after the day's record saves them, and reading saves nothing", async () => {
    const { goal } = await learner();
    const before = await read(goal);

    expect(before).toStrictEqual(["somethingNew: todo", "review: todo", "askBuddy: todo"]);
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);

    await saveDay({ goal });

    await expect(read(goal)).resolves.toStrictEqual(before);
  });

  it("complete once with no Brain Power, whatever the finish replays", async () => {
    const { goal, user } = await learner();
    const session = await saveDay({ goal });
    const block = await finishedReview({ finishedOn: TODAY, sessionId: session.id });

    const settle = () =>
      settleMissions({
        blockId: block.id,
        sessionId: session.id,
        timeZone: TIME_ZONE,
        userId: user.id,
      });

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
      prisma.userProgress.findUniqueOrThrow({ where: { userId: user.id } }),
    ).resolves.toMatchObject({ totalBrainPower: 0n });
  });

  it("count an activity on the day it was finished, not the day its session began", async () => {
    const { goal, user } = await learner();
    const yesterday = await saveDay({ goal });

    vi.setSystemTime(new Date("2026-12-11T03:05:00Z"));
    const record = await saveDay({ goal, localDate: TOMORROW });
    const block = await finishedReview({ finishedOn: TOMORROW, sessionId: yesterday.id });

    await expect(
      settleMissions({
        blockId: block.id,
        sessionId: record.id,
        timeZone: TIME_ZONE,
        userId: user.id,
      }),
    ).resolves.toMatchObject({ newlyDone: [{ kind: "review" }] });

    await expect(
      settleMissions({ sessionId: yesterday.id, timeZone: TIME_ZONE, userId: user.id }),
    ).resolves.toMatchObject({ newlyDone: [] });
  });

  it("save the day when its first activity is a question to the buddy", async () => {
    // The database's own clock dates a question.
    vi.useRealTimers();
    const { goal } = await learner();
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
      prisma.studySession.findMany({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject([{ localDate: getActivityDay({ finishedAt: new Date(), goal }) }]);
  });
});
