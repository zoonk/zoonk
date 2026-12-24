import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import { dailyProgressFixtureMany } from "@zoonk/testing/fixtures/progress";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { claimStudyReminderOffer } from "../reminders/claim-study-reminder-offer";
import { updateStudyReminder } from "../reminders/update-study-reminder";
import { answerBlockInOrder } from "./_test-utils/answer-block";
import { findWeekBeat } from "./_utils/week-beat";
import { toBlockPayload } from "./block-payload";
import { type CompletionStory } from "./completion-story-contract";
import { finishStudyBlock } from "./finish-study-block";
import { getStudyBlockStory } from "./get-study-block-story";
import { startStudyBlock } from "./start-study-block";

/** 21:08 on Wednesday, December 9 in São Paulo. */
const EVENING = new Date("2026-12-10T00:08:00Z");
const TIME_ZONE = "America/Sao_Paulo";
const WEDNESDAY = new Date("2026-12-09T00:00:00Z");

async function learner() {
  const user = await userFixture();
  const goal = await goalFixture({ timezone: TIME_ZONE, userId: user.id });
  await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });
  mockSession(user.id);

  return { goal, user };
}

function later(minutes: number): void {
  vi.setSystemTime(new Date(Date.now() + minutes * 60_000));
}

async function finishLessonWeek(openingOf?: string) {
  const { story } = await finishLesson(openingOf);
  return getWeek(story);
}

/** `openingOf` is the goal it's the first lesson of; without one, it's in no plan. */
async function finishLesson(openingOf?: string) {
  const { lesson } = await playableLessonFixture({ steps: ["explanation", "summary"] });

  if (openingOf) {
    await db
      .update(tables.goals)
      .set({ openingLessonId: lesson.id })
      .where(eq(tables.goals.id, openingOf));
  }

  const started = await startLibraryLesson({ input: { timeZone: TIME_ZONE }, lessonId: lesson.id });

  if (started.status !== "started") {
    throw new Error(`Expected the lesson to start, got ${started.status}`);
  }

  const complete = async () => {
    const result = await completeLibraryLesson({
      input: { runId: started.run.runId, timeZone: TIME_ZONE },
      lessonId: lesson.id,
    });

    return result.status === "completed" ? result.completion.story : undefined;
  };

  later(5);
  return { complete, story: await complete() };
}

async function startPractice({ goalId, userId }: { goalId: string; userId: string }) {
  const skill = await skillFixture();
  const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });
  const session = await studySessionFixture({ goalId, localDate: WEDNESDAY, userId });

  const block = await studySessionBlockFixture({
    estimatedMinutes: 3,
    kind: "practice",
    payload: toBlockPayload({ itemIds: [item.id], skillIds: [skill.id] }),
    sessionId: session.id,
  });

  const request = { blockId: block.id, input: { timeZone: TIME_ZONE }, sessionId: session.id };
  await startStudyBlock(request);
  await answerBlockInOrder({ blockId: block.id, sessionId: session.id });

  return {
    finish: async () => {
      const result = await finishStudyBlock(request);
      return result.status === "ready" ? result.completion.story : undefined;
    },
    request,
  };
}

async function finishNotebook(userId: string, earlierIds: string[] = []) {
  const skill = await skillFixture();
  const item = await itemFixture({ content: choiceItemContent(), skillId: skill.id });

  const mistake = await mistakeFixture({
    createdAt: new Date("2026-12-01T12:00:00Z"),
    itemId: item.id,
    skillId: skill.id,
    userId,
  });

  const answer = await answerMistakePractice({
    input: {
      answer: await pickInMistake({ mistakeId: mistake.id }),
      durationMs: 2000,
      itemId: mistake.itemId ?? "",
      run: { answerIds: earlierIds },
      showing: await mistakeShowing(mistake.id),
      timeZone: TIME_ZONE,
    },
    mistakeId: mistake.id,
  });

  if (answer.status !== "ready") {
    throw new Error("The mistake must be answered");
  }

  const answerIds = [...earlierIds, answer.feedback.answerId];
  const result = await finishMistakePractice({ answerIds, ended: true, timeZone: TIME_ZONE });

  return { answerIds, story: result.status === "ready" ? result.result.story : undefined };
}

function getWeek(story: CompletionStory | undefined) {
  return story?.beats.find((beat) => beat.kind === "week");
}

describe("the week's rings in a story", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(EVENING);
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("plays its goal's days once a day, for the first activity in any goal, and again on its replay", async () => {
    const { goal, user } = await learner();
    const other = await goalFixture({ timezone: TIME_ZONE, userId: user.id });
    const [monday, tuesday] = [new Date("2026-12-07T00:00:00Z"), new Date("2026-12-08T00:00:00Z")];

    await Promise.all([
      learningEventFixture({ goalId: goal.id, localDate: monday, userId: user.id }),
      learningEventFixture({ goalId: other.id, localDate: tuesday, userId: user.id }),
    ]);

    const practice = await startPractice({ goalId: goal.id, userId: user.id });
    later(3);
    const first = await practice.finish();
    const week = getWeek(first);

    expect(first?.beats[1]).toBe(week);
    expect(week).toMatchObject({ reminder: null, today: "2026-12-09" });

    expect(week?.days.map((day) => day.studied)).toStrictEqual([
      true,
      false,
      true,
      false,
      false,
      false,
      false,
    ]);

    later(3);
    await claimStudyReminderOffer({ locale: "en" });
    const [lesson, notebook] = [await finishLesson(), await finishNotebook(user.id)];

    expect(getWeek(lesson.story)).toBeUndefined();
    expect(getWeek(notebook.story)).toBeUndefined();
    await expect(practice.finish()).resolves.toStrictEqual(first);

    await expect(getStudyBlockStory(practice.request)).resolves.toMatchObject({ story: first });

    vi.setSystemTime(new Date("2026-12-10T03:00:00Z"));
    const replay = await getStudyBlockStory(practice.request);

    if (replay.status !== "ready") {
      throw new Error(replay.status);
    }

    expect(replay.story.beats[0]).toStrictEqual(first?.beats[0]);
    expect(getWeek(replay.story)).toBeUndefined();
  });

  it("belongs to the notebook when its practice is the day's first activity", async () => {
    const { goal, user } = await learner();

    const { story } = await finishNotebook(user.id);

    expect(getWeek(story)).toMatchObject({ today: "2026-12-09" });

    later(3);

    const week = await finishLessonWeek(goal.id);

    expect(week?.today).toBe("2026-12-09");
  });

  it("belongs to a call that made its day studied, and to no later one", async () => {
    const { user } = await learner();

    const [first, second] = ["2026-12-09T21:00:00Z", "2026-12-09T22:00:00Z"].map((endedAt) => ({
      endedAt: new Date(endedAt),
      id: crypto.randomUUID(),
    }));

    if (!first || !second) {
      throw new Error("Expected two calls");
    }

    await Promise.all(
      [first, second].map(({ endedAt, id }) =>
        learningEventFixture({
          contentIds: { conversationId: id },
          endedAt,
          kind: "conversation",
          localDate: WEDNESDAY,
          userId: user.id,
        }),
      ),
    );

    await expect(findWeekBeat({ activityId: first.id, userId: user.id })).resolves.toMatchObject({
      kind: "week",
      today: "2026-12-09",
    });

    await expect(findWeekBeat({ activityId: second.id, userId: user.id })).resolves.toBeNull();
  });

  it("counts an activity begun before midnight for the day it was finished on", async () => {
    const { goal, user } = await learner();
    await claimStudyReminderOffer({ locale: "en" });
    await finishLesson();

    vi.setSystemTime(new Date("2026-12-10T02:55:00Z"));
    const practice = await startPractice({ goalId: goal.id, userId: user.id });
    vi.setSystemTime(new Date("2026-12-10T03:05:00Z"));

    expect(getWeek(await practice.finish())).toMatchObject({ today: "2026-12-10" });

    await expect(
      db.query.dailyProgress.findMany({
        columns: { date: true, lessonsCompleted: true },
        orderBy: { date: "asc" },
        where: { userId: user.id },
      }),
    ).resolves.toStrictEqual([
      { date: WEDNESDAY, lessonsCompleted: 1 },
      { date: new Date("2026-12-10T00:00:00Z"), lessonsCompleted: 1 },
    ]);
  });

  it("makes both days studied when one notebook practice runs past midnight", async () => {
    const { user } = await learner();
    vi.setSystemTime(new Date("2026-12-10T02:58:00Z"));
    const { answerIds } = await finishNotebook(user.id);
    vi.setSystemTime(new Date("2026-12-10T03:02:00Z"));
    const { story } = await finishNotebook(user.id, answerIds);

    expect(getWeek(story)).toMatchObject({ today: "2026-12-10" });

    expect(
      getWeek(story)
        ?.days.map((day) => day.studied)
        .slice(0, 5),
    ).toStrictEqual([false, false, true, true, false]);
  });

  it("brings the glasses for seven days studied with the seventh day's first activity", async () => {
    const { goal, user } = await learner();

    await dailyProgressFixtureMany(
      Array.from({ length: 6 }, (_, index) => ({
        date: new Date(Date.UTC(2026, 10, index + 1)),
        lessonsCompleted: 1,
        userId: user.id,
      })),
    );

    const practice = await startPractice({ goalId: goal.id, userId: user.id });
    const story = await practice.finish();

    expect(story?.beats).toContainEqual(
      expect.objectContaining({ key: "catEye", kind: "milestone", milestoneKind: "glasses" }),
    );
  });
});

describe("the reminder ask in a lesson's story", () => {
  beforeEach(() => {
    freezeClock();
    vi.setSystemTime(EVENING);
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("asks at the finish time of the first lesson of a plan of theirs, on a day already studied too", async () => {
    const { goal, user } = await learner();
    const practice = await startPractice({ goalId: goal.id, userId: user.id });

    expect(getWeek(await practice.finish())?.reminder).toBeNull();

    later(1);
    const tried = await finishLesson();

    expect(tried.story?.beats[0]?.kind).toBe("done");
    expect(getWeek(tried.story)).toBeUndefined();

    later(1);
    const { story } = await finishLesson(goal.id);

    expect(story?.beats.map((beat) => beat.kind).slice(0, 2)).toStrictEqual(["done", "week"]);

    expect(getWeek(story)?.reminder).toStrictEqual({
      channel: "email",
      time: "21:15",
      timeZone: TIME_ZONE,
    });
  });

  it("offers push to a phone app", async () => {
    const { goal } = await learner();

    vi.mocked(headers).mockResolvedValue(
      new Headers({ "user-agent": "Zoonk/1 CFNetwork/3826 Darwin/27.0.0" }),
    );

    const week = await finishLessonWeek(goal.id);

    expect(week?.reminder?.channel).toBe("push");
  });

  it("asks once per learner, and keeps the rings the lesson earned", async () => {
    const { goal } = await learner();
    const first = await finishLesson(goal.id);

    expect(getWeek(first.story)?.reminder).not.toBeNull();

    await claimStudyReminderOffer({ locale: "en" });

    expect(getWeek(await first.complete())).toMatchObject({ reminder: null });
    await expect(finishLessonWeek(goal.id)).resolves.toBeUndefined();
  });

  it("never asks once a channel is on, or when the story is opened on a later day", async () => {
    const { goal } = await learner();
    const { complete } = await finishLesson(goal.id);

    vi.setSystemTime(new Date(EVENING.getTime() + 24 * 3_600_000));

    const replay = await complete();

    expect(replay?.beats[0]?.kind).toBe("done");
    expect(getWeek(replay)).toBeUndefined();

    await updateStudyReminder({ emailOn: true, locale: "en" });

    await expect(finishLessonWeek(goal.id)).resolves.toMatchObject({ reminder: null });
  });
});
