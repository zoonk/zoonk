import { type Goal, db, matching, tables } from "@zoonk/db";
import { playableMistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../../_test-utils/frozen-clock";
import { mistakeShowing, pickInMistake } from "../../_test-utils/shown-choice";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { createLessonQuestion } from "../../lesson-questions/create-lesson-question";
import { answerMistakePractice } from "../../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../../mistakes/finish-mistake-practice";
import { getMistakePractice } from "../../mistakes/get-mistake-practice";
import { pathGoalFixture, pick } from "../../stops/_test-utils/path-goal";
import { loadGoalNext } from "../../stops/_utils/goal-agenda";
import { dueSkillFixture, skillQuestionsFixture } from "../_test-utils/session-goal";
import { type MissionKind } from "./catalog";
import { loadGoalMissions, loadMissionDocument } from "./goal-missions";
import { settleMissions } from "./settle-missions";

const TIME_ZONE = "America/Sao_Paulo";
const NOON = new Date("2026-12-10T15:00:00Z");
const TODAY = new Date("2026-12-10T00:00:00Z");
const TOMORROW = new Date("2026-12-11T00:00:00Z");

function offeredLately(kinds: readonly MissionKind[]) {
  return { picks: kinds.map((kind) => ({ anchor: {}, kind, total: 1 })), version: 1 };
}

async function learner() {
  const fixture = await pathGoalFixture({
    chapters: [{ lessons: 9, title: "Share prices" }],
    goal: { timezone: TIME_ZONE },
  });

  const { skills, user } = fixture;
  const skill = pick(skills, 1);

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

  await Promise.all([
    dueSkillFixture({ skillId: skill.id, userId: user.id }),
    skillQuestionsFixture(skill.id),
  ]);

  return { ...fixture, earlier };
}

function mistakesFixture({ count, goal, skillId }: { count: number; goal: Goal; skillId: string }) {
  const yesterday = new Date(Date.now() - 86_400_000);

  return Promise.all(
    Array.from({ length: count }, () =>
      playableMistakeFixture({ createdAt: yesterday, skillId, userId: goal.userId }),
    ),
  );
}

function mistakePracticeFixture({ answers, goal }: { answers: number; goal: Goal }) {
  return learningEventFixture({
    correctAnswers: answers - 1,
    goalId: goal.id,
    incorrectAnswers: 1,
    kind: "questions",
    lessonKind: "mistakePractice",
    userId: goal.userId,
  });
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
    freezeClock(NOON);
  });

  it("are the same before and after the day's record saves them, and reading saves nothing", async () => {
    const { earlier, goal } = await learner();
    const { result: before, writes } = await countDatabaseStatements(() => read(goal));

    expect(writes).toBe(0);

    expect(before).toStrictEqual(["somethingNew: todo", "review: todo", "askBuddy: todo"]);

    await expect(
      db.$count(
        tables.studySessions,
        matching.studySessions({ goalId: goal.id, id: { ne: earlier.id } }),
      ),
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
      db.query.userProgress.findFirst({ where: { userId: user.id } }),
    ).resolves.toBeUndefined();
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

  it("ask for a round of ten mistakes only once more than twenty wait", async () => {
    const { goal, skills } = await learner();
    const skillId = pick(skills, 1).id;

    await mistakesFixture({ count: 20, goal, skillId });

    await expect(read(goal)).resolves.toContain("askBuddy: todo");

    await mistakesFixture({ count: 1, goal, skillId });

    await expect(read(goal)).resolves.toStrictEqual([
      "somethingNew: todo",
      "review: todo",
      "practiceMistakes: todo",
    ]);

    const missions = await loadGoalMissions({ goal, next: await readNext(goal), now: new Date() });

    expect(missions.find(({ kind }) => kind === "practiceMistakes")).toMatchObject({
      detail: { count: 10 },
      opens: { goalId: goal.id, kind: "stop", stopKey: expect.stringMatching(/^mistakes:/u) },
      total: 10,
    });

    // With nothing on Today to open, the notebook's own practice still completes it.
    const next = await readNext(goal);

    const skipped = { ...next, mistakes: null };
    const left = await loadGoalMissions({ goal, next: skipped, now: new Date() });

    expect(left.find(({ kind }) => kind === "practiceMistakes")).toMatchObject({
      opens: { kind: "mistakePractice" },
    });
  });

  it("finish the mistakes mission once ten were practiced, crediting the run that did it", async () => {
    const { goal, skills, user } = await learner();
    await mistakesFixture({ count: 21, goal, skillId: pick(skills, 1).id });
    const session = await saveDay({ goal });

    await mistakePracticeFixture({ answers: 4, goal });

    await expect(read(goal)).resolves.toContain("practiceMistakes: todo");

    const run = await mistakePracticeFixture({ answers: 6, goal });
    const source = { id: run.id, kind: "mistakePractice" };

    await expect(
      settleMissions({ sessionId: session.id, source, userId: user.id }),
    ).resolves.toMatchObject({
      newlyClaimed: [{ kind: "practiceMistakes" }],
      newlyDone: [{ kind: "practiceMistakes" }],
    });

    await expect(read(goal)).resolves.toContain("practiceMistakes: done");
  });

  it("celebrate the mistakes mission at the end of the round that finished it", async () => {
    // The database's own clock dates a run.
    vi.useRealTimers();
    const { goal, skills } = await learner();
    const mistakes = await mistakesFixture({ count: 21, goal, skillId: pick(skills, 1).id });
    const practice = await getMistakePractice({ goalId: goal.id, timeZone: TIME_ZONE });
    const entries = practice.status === "ready" ? practice.practice : [];

    expect(entries).toHaveLength(10);

    const shown = await Promise.all(
      entries.map(async ({ mistakeId }) => ({
        answer: await pickInMistake({ mistakeId, right: true }),
        itemId: mistakes.find(({ id }) => id === mistakeId)?.itemId ?? "",
        mistakeId,
        showing: await mistakeShowing(mistakeId),
      })),
    );

    // Each answer joins the run the ones before it started.
    const answerIds = await shown.reduce<Promise<string[]>>(
      async (earlier, { mistakeId, ...input }) => {
        const ids = await earlier;

        const answered = await answerMistakePractice({
          input: {
            ...input,
            durationMs: 20_000,
            run: { answerIds: ids, goalId: goal.id },
            timeZone: TIME_ZONE,
          },
          mistakeId,
        });

        return [...ids, answered.status === "ready" ? answered.feedback.answerId : ""];
      },
      Promise.resolve([]),
    );

    await expect(
      finishMistakePractice({ answerIds, ended: true, goalId: goal.id, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({
      result: { missionMoment: { completed: ["practiceMistakes"] } },
      status: "ready",
    });

    await expect(read(goal)).resolves.toContain("practiceMistakes: done");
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
      db.query.studySessions.findMany({ where: { goalId: goal.id, id: { ne: earlier.id } } }),
    ).resolves.toMatchObject([{ localDate: getActivityDay({ finishedAt: new Date(), goal }) }]);
  });
});
