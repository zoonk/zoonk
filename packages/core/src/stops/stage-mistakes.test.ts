import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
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
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

/**
 * A goal at the start of its second stage: the first one is over, and the learner finished a lesson
 * yesterday. `key` names the second stage's mistakes.
 */
async function stageTwoFixture() {
  const fixture = await pathGoalFixture({
    chapters: [
      { lessons: 9, title: "How shares work" },
      { lessons: 9, title: "Living on dividends" },
    ],
  });

  const { goal, items, lessons, user } = fixture;

  const fight = pick(
    items.filter(({ kind }) => kind === "boss"),
    0,
  );

  await settleItems({
    ids: items.filter((item) => item.position <= fight.position).map(({ id }) => id),
  });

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

  const stageItems = items.filter((item) => item.position > fight.position);

  return { ...fixture, key: `mistakes:${pick(stageItems, 0).stage}`, stageItems };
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

function mistakesBlocks(goalId: string) {
  return db.query.studySessionBlocks.findMany({
    where: { mistakesStage: { isNotNull: true }, session: { goalId } },
  });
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

describe("a stage's mistakes", () => {
  it("come first at the start of a stage, sized only once started, with the oldest ten and one per topic first", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key } = fixture;

    // Three misses on the first topic and two on the second come before one on each of six others.
    const rows = await Promise.all(
      [0, 0, 0, 1, 1, 2, 3, 4, 5, 6, 7].map((skill, index) =>
        missed({ days: 20 - index, fixture, skill }),
      ),
    );

    const offer = await readNext(goal.id);

    expect(offer.nextKey).toBe(key);
    expect(offer.block.stops.map((stop) => stop.kind)).not.toContain("mistakes");

    expect(offer.mistakes).toMatchObject({
      blockId: null,
      canSkip: true,
      key,
      kind: "mistakes",
      questions: null,
      status: "todo",
      title: null,
    });

    const { opening, stop } = await startedStop({ goalId: goal.id, stopKey: key });
    const [block] = await mistakesBlocks(goal.id);
    const picked = [0, 3, 5, 6, 7, 8, 9, 10, 1, 2].map((index) => pick(rows, index).id);

    expect(opening).toStrictEqual({
      blockId: block?.id,
      kind: "mistakesPractice",
      sessionId: block?.sessionId,
    });

    expect(stop).toMatchObject({ blockId: block?.id, key, questions: 10, status: "active" });
    expect(block).toMatchObject({ kind: "practice", status: "active" });
    expect(readBlockPayload(block ?? { payload: {} }).mistakeIds).toStrictEqual(picked);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { answeredShare: 0, key, questions: 10, status: "active" },
      nextKey: key,
    });
  });

  it("asks only the goal's own mistakes from before today, never one from before it began or from another goal", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key, skills, user } = fixture;
    const other = await goalFixture({ createdAt: goal.createdAt, userId: user.id });

    const [elsewhere, here] = await Promise.all(
      [other.id, goal.id].map((goalId) =>
        studySessionFixture({ goalId, localDate: daysAgo(3), userId: user.id }),
      ),
    );

    const answered = async (studySessionId: string | null, skill: number) => {
      const item = await itemFixture({
        content: choiceItemContent(),
        skillId: pick(skills, skill).id,
      });

      const attempt = await attemptFixture({
        answeredAt: daysAgo(3),
        isCorrect: false,
        itemId: item.id,
        skillId: item.skillId,
        studySessionId,
        userId: user.id,
      });

      return mistakeFixture({
        attemptId: attempt.id,
        createdAt: daysAgo(3),
        itemId: item.id,
        skillId: item.skillId,
        userId: user.id,
      });
    };

    // The same topic was in an earlier goal, where the learner missed a question on it.
    const before = new Date(goal.createdAt.getTime() - MS_PER_DAY);

    const [foreign, own, inherited, today] = await Promise.all([
      answered(elsewhere?.id ?? null, 1),
      answered(here?.id ?? null, 2),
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

    await startedStop({ goalId: goal.id, stopKey: key });
    const [block] = await mistakesBlocks(goal.id);

    expect(readBlockPayload(block ?? { payload: {} }).mistakeIds).toStrictEqual([own.id]);

    const untouched = await db.query.mistakes.findMany({
      where: { id: { in: [foreign.id, inherited.id, today.id] }, status: "open" },
    });

    expect(untouched).toHaveLength(3);
  });

  it("isn't offered without a mistake to fix, before the goal's first finished lesson, or once the stage is touched", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key, stageItems } = fixture;

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    // Fixing a mistake needs a later day than the miss.
    const today = await missed({ days: 0, fixture, skill: 1 });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    await db
      .update(tables.mistakes)
      .set({ missedAt: daysAgo(2) })
      .where(eq(tables.mistakes.id, today.id));

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: { key } });

    // A practice the learner passes over doesn't touch the stage.
    const practice = pick(
      stageItems.filter((item) => item.kind === "practice"),
      0,
    );

    await settleItems({ ids: [practice.id], status: "skipped" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: { key } });

    const first = pick(stageItems, 0);
    await settleItems({ ids: [first.id] });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    await expect(
      startStop({ goalId: goal.id, stopKey: key, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ next: { mistakes: null }, status: "changed" });

    await expect(mistakesBlocks(goal.id)).resolves.toHaveLength(0);
  });

  it("isn't offered at a stage's start before the goal has a finished lesson", async () => {
    freezeClock(PATH_NOW);
    const fixture = await pathGoalFixture();
    const { goal, items, lessons } = fixture;

    await missed({ days: 3, fixture, skill: 1 });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: null,
      nextKey: `lesson:${lessons[0]?.id}`,
    });

    await expect(
      startStop({
        goalId: goal.id,
        stopKey: `mistakes:${pick(items, 0).stage}`,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });
  });

  it("passes over an unstarted offer once a lesson of the stage starts, and after that lesson is skipped", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, stageItems } = fixture;
    const stopKey = `lesson:${pick(stageItems, 0).lessonId}`;

    await missed({ days: 3, fixture, skill: 1 });

    await startedStop({ goalId: goal.id, stopKey });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });

    await skippedStop({ goalId: goal.id, stopKey });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
  });

  it("makes one run when two starts arrive together, and refuses a key for another stage", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, items, key } = fixture;

    await Promise.all([1, 2].map((skill) => missed({ days: 3, fixture, skill })));

    await expect(
      startStop({
        goalId: goal.id,
        stopKey: `mistakes:${pick(items, 0).stage}`,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(
      startStop({ goalId: goal.id, stopKey: "mistakes:999", timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    const start = () => startStop({ goalId: goal.id, stopKey: key, timeZone: PATH_ZONE });
    const results = await Promise.all([start(), start()]);
    const blocks = await mistakesBlocks(goal.id);

    expect(results.map((result) => result.status)).toStrictEqual(["started", "started"]);
    expect(blocks).toHaveLength(1);

    expect(
      results.map((result) => (result.status === "started" ? result.opening.kind : null)),
    ).toStrictEqual(["mistakesPractice", "mistakesPractice"]);
  });

  it("is gone once skipped, and stays gone for that stage", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key, stageItems } = fixture;

    await missed({ days: 3, fixture, skill: 1 });

    const skipped = await skippedStop({ goalId: goal.id, stopKey: key });

    expect(skipped.next).toMatchObject({
      mistakes: null,
      nextKey: `lesson:${pick(stageItems, 0).lessonId}`,
    });

    await expect(mistakesBlocks(goal.id)).resolves.toMatchObject([{ status: "skipped" }]);

    await expect(
      startStop({ goalId: goal.id, stopKey: key, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(
      skipStop({ goalId: goal.id, stopKey: key, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    vi.setSystemTime(new Date(PATH_NOW.getTime() + MS_PER_DAY));

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
  });

  it("stays for the stage when a skip arrives with no mistake to fix", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key } = fixture;

    await expect(
      skipStop({ goalId: goal.id, stopKey: key, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(mistakesBlocks(goal.id)).resolves.toHaveLength(0);

    await missed({ days: 3, fixture, skill: 1 });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: { key }, nextKey: key });
  });

  it("keeps a started run after the stage moves on, and finishes it days later without asking again", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key, stageItems, user } = fixture;

    await Promise.all([1, 2].map((skill) => missed({ days: 3, fixture, skill })));

    const { opening } = await startedStop({ goalId: goal.id, stopKey: key });
    const blockId = opening.kind === "mistakesPractice" ? opening.blockId : "";
    const first = await answerFirst(blockId);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { answeredShare: 0.5, key, status: "active" },
    });

    // Two days later, with the stage's first lesson done since.
    vi.setSystemTime(new Date(PATH_NOW.getTime() + 2 * MS_PER_DAY));
    await settleItems({ ids: [pick(stageItems, 0).id] });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      mistakes: { blockId, key, status: "active" },
      nextKey: key,
    });

    const resumed = await startedStop({ goalId: goal.id, stopKey: key });

    expect(resumed.opening).toMatchObject({ blockId, kind: "mistakesPractice" });

    const left = await readPractice(blockId);

    expect(left.progress).toHaveLength(1);
    expect(left.practice.map(({ mistakeId }) => mistakeId)).not.toContain(first);
    expect(left.practice).toHaveLength(1);

    await answerFirst(blockId);
    const done = await readPractice(blockId);

    await expect(
      finishMistakePractice({
        answerIds: [],
        blockId,
        ended: true,
        roundId: done.roundId,
        timeZone: PATH_ZONE,
      }),
    ).resolves.toMatchObject({ result: { correct: 1, total: 1 }, status: "ready" });

    // Each day's answers count on the day they were given.
    await expect(
      db.$count(
        tables.learningEvents,
        matching.learningEvents({ lessonKind: "mistakePractice", userId: user.id }),
      ),
    ).resolves.toBe(2);

    await expect(
      db.query.studySessionBlocks.findFirst({ where: { id: blockId } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(readNext(goal.id)).resolves.toMatchObject({ mistakes: null });
  });

  it("counts only its own answers, never one given to its mistake in the notebook", async () => {
    freezeClock(PATH_NOW);
    const fixture = await stageTwoFixture();
    const { goal, key } = fixture;

    const rows = await Promise.all([1, 2].map((skill) => missed({ days: 3, fixture, skill })));
    const { opening } = await startedStop({ goalId: goal.id, stopKey: key });
    const blockId = opening.kind === "mistakesPractice" ? opening.blockId : "";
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

    await answerFirst(blockId);
    await answerFirst(blockId);
    const done = await readPractice(blockId);

    const doneBeat = expect.objectContaining({
      correct: 2,
      kind: "done",
      marks: ["right", "right"],
      total: 2,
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
    const fixture = await stageTwoFixture();
    const { goal, key, user } = fixture;
    const other = await goalFixture({ createdAt: goal.createdAt, userId: user.id });

    await missed({ days: 3, fixture, skill: 1 });
    const { opening } = await startedStop({ goalId: goal.id, stopKey: key });
    const blockId = opening.kind === "mistakesPractice" ? opening.blockId : "";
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
    const fixture = await stageTwoFixture();
    const { goal, key, user } = fixture;

    const rows = await Promise.all([1, 2].map((skill) => missed({ days: 3, fixture, skill })));

    const { opening } = await startedStop({ goalId: goal.id, stopKey: key });
    const blockId = opening.kind === "mistakesPractice" ? opening.blockId : "";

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
    ).resolves.toBe(2);
  });
});
