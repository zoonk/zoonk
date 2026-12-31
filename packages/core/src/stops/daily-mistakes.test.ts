import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { choiceItemContent, itemFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mistakeShowing, pickInMistake } from "../_test-utils/shown-choice";
import { answerMistakePractice } from "../mistakes/answer-mistake-practice";
import { finishMistakePractice } from "../mistakes/finish-mistake-practice";
import { getMistakePractice } from "../mistakes/get-mistake-practice";
import { daysAgo } from "../sessions/_test-utils/session-goal";
import { readBlockPayload } from "../sessions/block-payload";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

const KEY = "mistakes:2026-09-30";
const TOMORROW = new Date(PATH_NOW.getTime() + MS_PER_DAY);
const TOMORROW_KEY = "mistakes:2026-10-01";

/** A goal in the middle of a stage: the learner finished its first lesson yesterday. */
async function studiedGoalFixture(input: Parameters<typeof pathGoalFixture>[0] = {}) {
  const fixture = await pathGoalFixture(input);
  const { goal, items, lessons, user } = fixture;

  await settleItems({ ids: [pick(items, 0).id] });

  const yesterday = await studySessionFixture({
    goalId: goal.id,
    localDate: new Date("2026-09-29T00:00:00Z"),
    userId: user.id,
  });

  await studySessionBlockFixture({
    completedAt: daysAgo(1),
    kind: "learn",
    lessonId: pick(lessons, 0).id,
    sessionId: yesterday.id,
    status: "completed",
  });

  return fixture;
}

type Fixture = Awaited<ReturnType<typeof pathGoalFixture>>;

/** A question of the goal's topic the learner missed `days` days ago, asked on a question of its own. */
async function missed({
  days,
  fixture,
  skill,
}: {
  days: number;
  fixture: Pick<Fixture, "skills" | "user">;
  skill: number;
}) {
  const skillId = pick(fixture.skills, skill).id;
  const item = await itemFixture({ content: choiceItemContent(), skillId });

  return mistakeFixture({
    createdAt: daysAgo(days),
    itemId: item.id,
    skillId,
    userId: fixture.user.id,
  });
}

/** `count` mistakes from three days ago, on topics that take turns. */
function missedMany({
  count,
  fixture,
}: {
  count: number;
  fixture: Pick<Fixture, "skills" | "user">;
}) {
  return Promise.all(
    Array.from({ length: count }, (_, index) => missed({ days: 3, fixture, skill: index % 8 })),
  );
}

function mistakesBlocks(goalId: string) {
  return db.query.studySessionBlocks.findMany({ where: { kind: "practice", session: { goalId } } });
}

async function readPractice(blockId: string) {
  const result = await getMistakePractice({
    blockId,
    includeAllFormats: true,
    timeZone: PATH_ZONE,
  });

  if (result.status !== "ready") {
    throw new Error(`Expected the run's practice, got ${result.status}`);
  }

  return result;
}

async function answerFirst(blockId: string) {
  const batch = await readPractice(blockId);
  const { mistakeId, questions, showing } = pick(batch.practice, 0);

  await answerMistakePractice({
    input: {
      answer: await pickInMistake({ mistakeId, right: true }),
      attemptId: randomUUID(),
      durationMs: 1000,
      itemId: pick(questions, 0).itemId,
      run: {
        answerIds: batch.progress.flatMap(({ answerId }) => answerId ?? []),
        blockId,
        roundId: batch.roundId,
      },
      showing,
      timeZone: PATH_ZONE,
    },
    mistakeId,
  });

  return mistakeId;
}

async function startRun(goalId: string, stopKey = KEY) {
  const { opening } = await startedStop({ goalId, stopKey });

  if (opening.kind !== "mistakesPractice") {
    throw new Error(`Expected the mistakes player, got ${opening.kind}`);
  }

  return opening.blockId;
}

async function expectNoStart(goalId: string) {
  await expect(startStop({ goalId, stopKey: KEY, timeZone: PATH_ZONE })).resolves.toMatchObject({
    next: { mistakes: null },
    status: "changed",
  });
}

/** Answers what the run has left and ends it. */
async function finishRun(blockId: string) {
  const { practice, roundId } = await readPractice(blockId);

  for (const _ of practice) {
    // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
    await answerFirst(blockId);
  }

  return finishMistakePractice({
    answerIds: [],
    blockId,
    ended: true,
    roundId,
    timeZone: PATH_ZONE,
  });
}

describe("the day's mistakes", () => {
  it("are offered with ten questions, the oldest and one per topic first, in the middle of a stage", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal } = fixture;

    // Three misses on the first topic and two on the second come before one on each of six others.
    const rows = await Promise.all(
      [0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7].map((skill, index) =>
        missed({ days: 20 - index, fixture, skill }),
      ),
    );

    const offer = await readNext(goal.id);

    expect(offer.nextKey).toBe(`lesson:${pick(fixture.lessons, 1).id}`);
    expect(offer.block.stops.map((stop) => stop.kind)).not.toContain("mistakes");

    expect(offer.mistakes).toMatchObject({
      blockId: null,
      canSkip: true,
      key: KEY,
      kind: "mistakes",
      questions: 10,
      status: "todo",
    });

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: KEY });
    const [block] = await mistakesBlocks(goal.id);
    const picked = [0, 3, 5, 6, 7, 8, 9, 10, 1, 2].map((index) => pick(rows, index).id);

    expect(opening).toStrictEqual({
      blockId: block?.id,
      kind: "mistakesPractice",
      sessionId: block?.sessionId,
    });

    expect(stop).toMatchObject({ blockId: block?.id, key: KEY, questions: 10, status: "active" });
    expect(readBlockPayload(block ?? { payload: {} }).mistakeIds).toStrictEqual(picked);
  });

  it("asks only the goal's own mistakes from before today, never one from before it began or from another goal", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, skills, user } = fixture;
    const other = await goalFixture({ createdAt: goal.createdAt, userId: user.id });

    const elsewhere = await studySessionFixture({
      goalId: other.id,
      localDate: daysAgo(3),
      userId: user.id,
    });

    const item = await itemFixture({ content: choiceItemContent(), skillId: pick(skills, 1).id });

    const attempt = await attemptFixture({
      answeredAt: daysAgo(3),
      isCorrect: false,
      itemId: item.id,
      skillId: item.skillId,
      studySessionId: elsewhere.id,
      userId: user.id,
    });

    // The same topic was in an earlier goal, where the learner missed a question on it.
    const before = new Date(goal.createdAt.getTime() - MS_PER_DAY);

    await Promise.all([
      mistakeFixture({
        attemptId: attempt.id,
        createdAt: daysAgo(3),
        itemId: item.id,
        skillId: item.skillId,
        userId: user.id,
      }),
      missed({ days: 0, fixture, skill: 3 }).then((row) =>
        db
          .update(tables.mistakes)
          .set({ createdAt: before, missedAt: before })
          .where(eq(tables.mistakes.id, row.id))
          .returning()
          .then(foundRow),
      ),
      missed({ days: 0, fixture, skill: 4 }),
    ]);

    const own = await missedMany({ count: 9, fixture });

    // Twelve are open, and only nine of them are this goal's to fix today.
    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    await expectNoStart(goal.id);

    const tenth = await missed({ days: 2, fixture, skill: 5 });
    await startRun(goal.id);
    const [block] = await mistakesBlocks(goal.id);

    expect(readBlockPayload(block ?? { payload: {} }).mistakeIds.toSorted()).toStrictEqual(
      [...own, tenth].map((row) => row.id).toSorted(),
    );
  });

  it("aren't offered before the goal's first finished lesson", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    const { goal, lessons } = fixture;

    await missedMany({ count: 10, fixture });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: null,
      nextKey: `lesson:${lessons[0]?.id}`,
    });

    await expectNoStart(goal.id);
  });

  it("never lead, before a lesson, beside one under way or after it", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, items } = fixture;
    const lesson = pick(items, 1);
    const stopKey = `lesson:${lesson.lessonId}`;

    await missedMany({ count: 10, fixture });
    await startedStop({ goalId: goal.id, stopKey });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { key: KEY, status: "todo" },
      nextKey: stopKey,
    });

    await skippedStop({ goalId: goal.id, stopKey });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { key: KEY },
      nextKey: `lesson:${pick(items, 2).lessonId}`,
    });
  });

  it("come once a day: finished, they're gone until tomorrow, however many are left", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal } = fixture;

    await missedMany({ count: 20, fixture });

    await expect(finishRun(await startRun(goal.id))).resolves.toMatchObject({
      result: { correct: 10, total: 10 },
      status: "ready",
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    await expectNoStart(goal.id);

    vi.setSystemTime(TOMORROW);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { key: TOMORROW_KEY, questions: 10, status: "todo" },
      nextKey: `lesson:${pick(fixture.lessons, 1).id}`,
    });
  });

  it("are gone for the day once skipped, and come back tomorrow", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, items } = fixture;

    await missedMany({ count: 10, fixture });

    const skipped = await skippedStop({ goalId: goal.id, stopKey: KEY });

    expect(skipped.next).toMatchObject({
      mistakes: null,
      nextKey: `lesson:${pick(items, 1).lessonId}`,
    });

    await expect(mistakesBlocks(goal.id)).resolves.toHaveLength(0);

    await expectNoStart(goal.id);

    vi.setSystemTime(TOMORROW);

    // A request the learner's screen sent yesterday never reaches today's.
    await expect(
      skipStop({ goalId: goal.id, stopKey: KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: { key: TOMORROW_KEY } });
  });

  it("aren't offered on a day the learner practiced ten in the notebook", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, user } = fixture;

    await missedMany({ count: 10, fixture });

    const practiced = (answers: number) =>
      learningEventFixture({
        correctAnswers: answers,
        endedAt: PATH_NOW,
        goalId: goal.id,
        kind: "questions",
        lessonKind: "mistakePractice",
        userId: user.id,
      });

    await practiced(3);

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: { key: KEY } });

    await practiced(7);

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
  });

  it("make one run when two starts arrive together", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal } = fixture;

    await missedMany({ count: 20, fixture });

    const start = () => startStop({ goalId: goal.id, stopKey: KEY, timeZone: PATH_ZONE });
    const results = await Promise.all([start(), start()]);

    expect(results.map((result) => result.status)).toStrictEqual(["started", "started"]);
    await expect(mistakesBlocks(goal.id)).resolves.toHaveLength(1);
  });

  it("go on another day where they stopped, and that day asks no more once they're finished", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, user } = fixture;

    await missedMany({ count: 25, fixture });

    const blockId = await startRun(goal.id);
    const first = await answerFirst(blockId);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { answeredShare: 0.1, key: KEY, status: "active" },
    });

    vi.setSystemTime(TOMORROW);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { blockId, key: TOMORROW_KEY, status: "active" },
      nextKey: `lesson:${pick(fixture.lessons, 1).id}`,
    });

    await expect(startRun(goal.id, TOMORROW_KEY)).resolves.toBe(blockId);

    const left = await readPractice(blockId);

    expect(left.practice.map(({ mistakeId }) => mistakeId)).not.toContain(first);
    expect(left.practice).toHaveLength(9);

    await expect(finishRun(blockId)).resolves.toMatchObject({
      result: { correct: 9, total: 9 },
      status: "ready",
    });

    // Each day's answers count on the day they were given.
    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "mistakePractice", userId: user.id }),
      ),
    ).resolves.toBe(2);

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
  });

  it("skip a run left from another day together with today's", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal } = fixture;

    await missedMany({ count: 20, fixture });
    await startRun(goal.id);

    vi.setSystemTime(TOMORROW);
    await skippedStop({ goalId: goal.id, stopKey: TOMORROW_KEY });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
    await expect(mistakesBlocks(goal.id)).resolves.toMatchObject([{ status: "skipped" }]);
  });

  it("come once the plan is finished too", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, items } = fixture;

    await missedMany({ count: 10, fixture });
    await settleItems({ ids: items.map(({ id }) => id) });

    await expect(getGoalNext({ goalId: goal.id, timeZone: PATH_ZONE })).resolves.toMatchObject({
      next: { mistakes: { key: KEY, status: "todo" }, status: "finished" },
    });

    await expect(
      startStop({ goalId: goal.id, stopKey: KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({
      next: { mistakes: { status: "active" }, status: "finished" },
      opening: { kind: "mistakesPractice" },
      status: "started",
    });
  });

  it("counts only its own answers, never one given to its mistake in the notebook", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal } = fixture;

    const rows = await missedMany({ count: 10, fixture });
    const blockId = await startRun(goal.id);
    const elsewhere = pick(rows, 0);

    const notebook = await answerMistakePractice({
      input: {
        answer: await pickInMistake({ mistakeId: elsewhere.id, right: false }),
        attemptId: randomUUID(),
        durationMs: 1000,
        itemId: elsewhere.itemId ?? "",
        run: { answerIds: [] },
        showing: await mistakeShowing(elsewhere.id),
        timeZone: PATH_ZONE,
      },
      mistakeId: elsewhere.id,
    });

    for (const _ of rows) {
      // oxlint-disable-next-line no-await-in-loop -- One answer at a time, as a learner gives them.
      await answerFirst(blockId);
    }

    const done = await readPractice(blockId);

    const doneBeat = expect.objectContaining({
      correct: 10,
      kind: "done",
      marks: rows.map(() => "right"),
      total: 10,
    });

    await expect(
      finishMistakePractice({
        answerIds: notebook.status === "ready" ? [notebook.feedback.answerId] : [],
        blockId,
        ended: true,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(
      finishMistakePractice({
        answerIds: [],
        blockId,
        ended: true,
        roundId: done.roundId,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toMatchObject({
      result: { story: { beats: expect.arrayContaining([doneBeat]) } },
      status: "ready",
    });
  });

  it("plays on under its own goal while the learner has another goal open", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, user } = fixture;
    const other = await goalFixture({ createdAt: goal.createdAt, userId: user.id });

    await missedMany({ count: 10, fixture });
    const blockId = await startRun(goal.id);
    const read = { blockId, goalId: other.id, includeAllFormats: true, timeZone: PATH_ZONE };
    const batch = await getMistakePractice(read);

    if (batch.status !== "ready") {
      throw new Error(`Expected the run's practice, got ${batch.status}`);
    }

    const { mistakeId, questions, showing } = pick(batch.practice, 0);

    await expect(
      answerMistakePractice({
        input: {
          answer: await pickInMistake({ mistakeId, right: true }),
          attemptId: randomUUID(),
          durationMs: 1000,
          itemId: pick(questions, 0).itemId,
          run: { answerIds: [], blockId, goalId: other.id, roundId: batch.roundId },
          showing,
          timeZone: PATH_ZONE,
        },
        mistakeId,
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      finishMistakePractice({
        answerIds: [],
        blockId,
        ended: true,
        goalId: other.id,
        roundId: batch.roundId,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toMatchObject({ result: { total: 1 }, status: "ready" });

    await expect(
      db.query.learningEvents.findMany({
        columns: { goalId: true },
        where: { lessonKind: "mistakePractice", userId: user.id },
      }),
    ).resolves.toStrictEqual([{ goalId: goal.id }]);
  });

  it("earns nothing from a run whose every mistake couldn't be shown", async () => {
    freezeClock(PATH_NOW);
    const fixture = await studiedGoalFixture();
    const { goal, user } = fixture;

    const rows = await missedMany({ count: 10, fixture });

    const blockId = await startRun(goal.id);

    const finished = await finishMistakePractice({
      answerIds: [],
      blockId,
      ended: true,
      timeZone: PATH_ZONE,
      unplayableMistakeIds: rows.map(({ id }) => id),
    });

    expect(finished).toMatchObject({
      result: { brainPower: 0, missionMoment: null, total: 0 },
      status: "ready",
    });

    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "mistakePractice", userId: user.id }),
      ),
    ).resolves.toBe(0);

    await expect(
      db.$count(
        tables.mistakes,
        matching.mistakes({ id: { in: rows.map(({ id }) => id) }, status: "open" }),
      ),
    ).resolves.toBe(10);
  });
});
