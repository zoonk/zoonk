import { db, eq, foundRow, jsonAt, matching, sql, tables } from "@zoonk/db";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { FREE_LESSON_LIMIT } from "../entitlements/limits";
import { lessonPlace } from "../lesson-player/_test-utils/lesson-place";
import { isAnswerableStep } from "../lesson-player/lesson-run";
import { startLibraryLesson } from "../lesson-player/start-library-lesson";
import { updateLessonPlace } from "../lesson-player/update-lesson-place";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  listItems,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import {
  answerLessonCheck,
  playBlock,
  playLesson,
  readNext,
  startedStop,
} from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);
}

describe(startStop, () => {
  it("starts a stop once when two starts arrive together", async () => {
    setClock();
    const { goal, lessons } = await pathGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const start = () => startStop({ goalId: goal.id, stopKey, timeZone: PATH_ZONE });
    const results = await Promise.all([start(), start()]);

    expect(results.map((result) => result.status)).toStrictEqual(["started", "started"]);

    const [first, second] = results.map((result) => (result.status === "started" ? result : null));

    expect(first?.opening).toStrictEqual(second?.opening);

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({ session: { goalId: goal.id } }),
      ),
    ).resolves.toBe(1);
  });

  it("counts lesson 1 finished on its own as its block's first stop", async () => {
    setClock();
    const { chapters, goal, lessons } = await pathGoalFixture();
    const [first, second, third] = lessons.map(({ id }) => `lesson:${id}`);

    await db
      .update(tables.goals)
      .set({ openingLessonId: pick(lessons, 0).id })
      .where(eq(tables.goals.id, goal.id));

    await playLesson({
      lessonId: pick(lessons, 0).id,
      steps: pick(pick(chapters, 0).rows, 0).steps,
    });

    const next = await readNext(goal.id);

    expect(next.nextKey).toBe(second);

    expect(next.block.stops.slice(0, 3).map(({ key, status }) => [key, status])).toStrictEqual([
      [first, "done"],
      [second, "todo"],
      [third, "todo"],
    ]);
  });

  it("counts lesson 1 played on its own in its block's Brain Power", async () => {
    setClock();

    const { chapters, goal, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 2, title: "How shares work" },
        { lessons: 6, title: "Picking dividend payers" },
      ],
    });

    const [first, second] = [pick(lessons, 0), pick(lessons, 1)];
    const steps = (index: number) => pick(pick(chapters, 0).rows, index).steps;

    await db
      .update(tables.goals)
      .set({ openingLessonId: first.id })
      .where(eq(tables.goals.id, goal.id));

    await playLesson({ lessonId: first.id, steps: steps(0) });

    const started = await startedStop({ goalId: goal.id, stopKey: `lesson:${second.id}` });
    const sessionId = started.opening.kind === "lesson" ? started.opening.sessionId : undefined;
    await playLesson({ lessonId: second.id, sessionId, steps: steps(1) });

    const practice = await startedStop({ goalId: goal.id, stopKey: `practice:lesson:${first.id}` });

    if (practice.opening.kind !== "session" || !practice.opening.blockId) {
      throw new Error("Expected the practice to open on the session screen");
    }

    const { completion } = await playBlock({
      blockId: practice.opening.blockId,
      sessionId: practice.opening.sessionId,
    });

    const [opening, [blocks]] = await Promise.all([
      db.query.learningEvents
        .findFirst({
          columns: { brainPower: true },
          where: {
            RAW: (row) => jsonAt(row.contentIds, ["lessonId"]).eq(first.id),
            endedAt: { isNotNull: true },
          },
        })
        .then(foundRow),
      db
        .select({ brainPower: sql<number>`sum(${tables.studySessionBlocks.brainPower})::int` })
        .from(tables.studySessionBlocks)
        .where(matching.studySessionBlocks({ session: { goalId: goal.id }, status: "completed" })),
    ]);

    expect(opening.brainPower).toBeGreaterThan(0);

    expect(completion.story?.beats.at(-1)).toMatchObject({
      brainPower: opening.brainPower + (blocks?.brainPower ?? 0),
      kind: "block",
    });
  });

  it("starts a lesson as a block of the day's record and reads it as under way", async () => {
    setClock();
    const { goal, items, lessons } = await pathGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { next, opening, stop } = await startedStop({ goalId: goal.id, stopKey });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { session: { goalId: goal.id } },
        with: { session: true },
      }),
    );

    expect(opening).toStrictEqual({
      blockId: block.id,
      kind: "lesson",
      lessonId: lessons[0]?.id,
      sessionId: block.sessionId,
    });

    expect(block).toMatchObject({
      kind: "learn",
      lessonId: lessons[0]?.id,
      position: 0,
      session: { localDate: PATH_TODAY, userId: goal.userId },
      status: "active",
    });

    expect(block.payload).toMatchObject({ planItemId: items[0]?.id, planItemKey: stopKey });
    expect(stop).toMatchObject({ blockId: block.id, key: stopKey, status: "active" });
    expect(next.nextKey).toBe(stopKey);

    expect(next.block.stops.map((shown) => shown.status)).toStrictEqual([
      "active",
      "todo",
      "todo",
      "todo",
    ]);

    const again = await startedStop({ goalId: goal.id, stopKey });

    expect(again.opening).toStrictEqual(opening);
  });

  it("starts any stop on the path that isn't over, and leaves what comes next where it was", async () => {
    setClock();
    const { goal, lessons } = await pathGoalFixture();
    const later = `lesson:${pick(lessons, 7).id}`;
    const { next, stop } = await startedStop({ goalId: goal.id, stopKey: later });

    expect(stop).toMatchObject({ key: later, status: "active" });
    expect(next.nextKey).toBe(`lesson:${pick(lessons, 0).id}`);
  });

  it("saves a path from before stages before it starts anything on it", async () => {
    setClock();
    const { goal, lessons, plan } = await pathGoalFixture({ saved: false });
    const { next } = await startedStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}` });

    expect(next.block.stops.map(({ kind }) => kind)).toStrictEqual([
      "lesson",
      "lesson",
      "lesson",
      "practice",
    ]);

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputsKey: expect.stringMatching(/^stages:/u) });
  });

  it("answers changed with what's there for a stop the goal no longer holds", async () => {
    setClock();
    const { goal, items, lessons } = await pathGoalFixture();
    const nextKey = `lesson:${lessons[1]?.id}`;
    const stale = { goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}`, timeZone: PATH_ZONE };

    await settleItems({ ids: [pick(items, 0).id] });

    for (const stopKey of [
      stale.stopKey,
      `lesson:${crypto.randomUUID()}`,
      "review:2026-09-29",
      "mock:15",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- Each key is refused on its own.
      await expect(startStop({ ...stale, stopKey })).resolves.toMatchObject({
        next: { nextKey },
        status: "changed",
      });
    }

    await expect(
      db.$count(
        tables.studySessionBlocks,
        matching.studySessionBlocks({ session: { goalId: goal.id } }),
      ),
    ).resolves.toBe(0);
  });

  it("asks for a lesson that isn't written before it claims or creates anything", async () => {
    setClock();
    const { goal, lessons } = await pathGoalFixture();

    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending" })
      .where(eq(tables.lessons.id, foundRow(lessons[0]).id));

    await expect(
      startStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}`, timeZone: PATH_ZONE }),
    ).resolves.toStrictEqual({
      status: "writingNeeded",
      writing: { kind: "lesson", lessonId: lessons[0]?.id },
    });

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);

    await expect(
      db.$count(tables.usageRecords, eq(tables.usageRecords.userId, goal.userId)),
    ).resolves.toBe(0);
  });

  it("takes a withdrawn lesson still on the path off it", async () => {
    setClock();
    const { goal, lessons, plan } = await pathGoalFixture();

    await db
      .update(tables.lessons)
      .set({ contentStatus: "failed", setAsideAt: PATH_NOW })
      .where(eq(tables.lessons.id, foundRow(lessons[0]).id));

    await expect(
      startStop({ goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}`, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ status: "changed" });

    const items = await listItems(plan.id);

    expect(items.map((item) => item.lessonId)).not.toContain(lessons[0]?.id);
  });

  it("starts nothing for another learner, or for a goal that isn't active", async () => {
    setClock();
    const { goal, lessons } = await pathGoalFixture();
    const other = await userFixture();
    const input = { goalId: goal.id, stopKey: `lesson:${lessons[0]?.id}`, timeZone: PATH_ZONE };

    mockSession(other.id);

    await expect(startStop(input)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(goal.userId);
    await db.update(tables.goals).set({ status: "paused" }).where(eq(tables.goals.id, goal.id));

    await expect(startStop(input)).resolves.toStrictEqual({ status: "goalNotActive" });

    await expect(
      db.$count(tables.studySessions, eq(tables.studySessions.goalId, goal.id)),
    ).resolves.toBe(0);
  });
});

describe("a lesson's ring", () => {
  it("fills with the answers of the lesson's own run, never with another lesson's from the same session", async () => {
    setClock();
    const { chapters, goal, lessons } = await pathGoalFixture();
    const [first, second] = [pick(lessons, 0), pick(lessons, 1)];
    const steps = (index: number) => pick(pick(chapters, 0).rows, index).steps;

    const started = await startedStop({ goalId: goal.id, stopKey: `lesson:${first.id}` });
    const sessionId = started.opening.kind === "lesson" ? started.opening.sessionId : undefined;

    await playLesson({ lessonId: first.id, sessionId, steps: steps(0) });
    await startedStop({ goalId: goal.id, stopKey: `lesson:${second.id}` });

    const ring = async () => {
      const { block } = await readNext(goal.id);
      return block.stops.find((stop) => stop.lessonId === second.id)?.answeredShare;
    };

    await expect(ring()).resolves.toBe(0);

    const opened = await startLibraryLesson({
      input: { studySessionId: sessionId, timeZone: PATH_ZONE },
      lessonId: second.id,
    });

    if (opened.status !== "started") {
      throw new Error(opened.status);
    }

    const place = lessonPlace(pick(steps(1), 1).id);
    await updateLessonPlace({ input: { place, runId: opened.run.runId }, lessonId: second.id });

    await expect(ring()).resolves.toBe(0.5);

    await answerLessonCheck({ lessonId: second.id, sessionId, steps: steps(1) });

    const answerable = steps(1).filter((step) => isAnswerableStep(step)).length;

    await expect(ring()).resolves.toBe(1 / answerable);

    await db
      .update(tables.steps)
      .set({ retiredAt: PATH_NOW })
      .where(eq(tables.steps.lessonId, second.id));

    await libraryStepFixture({ lessonId: second.id, position: 0, version: 2 });

    await expect(ring()).resolves.toBe(1 / answerable);
  });
});

async function studyLessons({
  chapters,
  goalId,
  indexes,
}: {
  chapters: Awaited<ReturnType<typeof pathGoalFixture>>["chapters"];
  goalId: string;
  indexes: readonly number[];
}) {
  const rows = chapters.flatMap((chapter) => chapter.rows);
  const blocks: string[] = [];

  for (const index of indexes) {
    const { lesson, steps } = pick(rows, index);

    // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
    const { opening } = await startedStop({ goalId, stopKey: `lesson:${lesson.id}` });

    blocks.push(opening.kind === "lesson" ? opening.blockId : "");
    // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
    await playLesson({ lessonId: lesson.id, steps });
  }

  return db.query.studySessionBlocks
    .findFirst({ where: { id: foundRow(blocks.at(-1)) } })
    .then(foundRow);
}

describe("finishing a lesson", () => {
  it("marks its stop done with the day it was finished on, and fills its part of the stage", async () => {
    setClock();
    const { chapters, goal, items, lessons } = await pathGoalFixture();
    const block = await studyLessons({ chapters, goalId: goal.id, indexes: [0] });

    expect(block).toMatchObject({ finishedOn: PATH_TODAY, status: "completed" });

    expect(block.payload).toMatchObject({
      storyFacts: {
        opening: {
          stage: {
            before: 0,
            end: { kind: "trickster", stopKey: `boss:${items[0]?.stage}` },
            lessonsDone: 1,
            lessonsTotal: 9,
            number: 1,
          },
        },
      },
    });

    expect(block.payload).not.toHaveProperty("storyFacts.finishedBlock");

    await expect(
      db.query.planItems.findFirst({ where: { id: foundRow(items).id } }).then(foundRow),
    ).resolves.toMatchObject({ completedAt: PATH_NOW, status: "done" });

    const next = await readNext(goal.id);

    expect(next.nextKey).toBe(`lesson:${lessons[1]?.id}`);
    expect(next.stage).toMatchObject({ lessonsDone: 1 });

    expect(next.block.stops.map((stop) => stop.status)).toStrictEqual([
      "done",
      "todo",
      "todo",
      "todo",
    ]);
  });

  it("ends a block whose practice was skipped first, and says what comes next while that is prepared", async () => {
    setClock();
    const { chapters, goal, items } = await pathGoalFixture();
    const [practice, later] = [pick(items, 3), pick(items, 4)];

    await settleItems({ ids: [practice.id], status: "skipped" });

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(eq(tables.planItems.id, later.id));

    const block = await studyLessons({ chapters, goalId: goal.id, indexes: [0, 1, 2] });

    expect(block.payload).toMatchObject({
      storyFacts: {
        finishedBlock: {
          lessonsDone: 3,
          nextKind: "lesson",
          stops: [
            { kind: "lesson", status: "done" },
            { kind: "lesson", status: "done" },
            { kind: "lesson", status: "done" },
            { kind: "practice", status: "skipped" },
          ],
          title: "How shares work",
        },
      },
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { stage: { lessonsDone: 3 }, status: "preparing" },
    });
  });

  it("completes a stage whose fight was already won, and finishes the goal with it", async () => {
    setClock();

    const { chapters, goal, items } = await pathGoalFixture({
      chapters: [{ lessons: 1, title: "One" }],
    });

    await settleItems({ ids: [pick(items, 1).id] });

    const block = await studyLessons({ chapters, goalId: goal.id, indexes: [0] });

    expect(block.payload).toMatchObject({
      storyFacts: {
        finishedGoalId: goal.id,
        stageWon: { by: "lesson", lessonsDone: 1, next: null, number: 1 },
      },
    });

    expect(block.payload).not.toHaveProperty("storyFacts.finishedBlock");

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { fights: [], status: "finished" },
    });
  });
});

describe("a day's record", () => {
  it("is made with the day's missions by the first start, and a lesson finished the next day counts for that day", async () => {
    setClock();
    const { chapters, goal, lessons } = await pathGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { opening } = await startedStop({ goalId: goal.id, stopKey });
    const tomorrow = new Date(PATH_TODAY.getTime() + 24 * 60 * 60 * 1000);

    const first = foundRow(
      await db.query.studySessions.findFirst({
        where: { id: opening.kind === "lesson" ? opening.sessionId : "" },
      }),
    );

    expect(first.localDate).toStrictEqual(PATH_TODAY);
    expect(first.missions).toMatchObject({ source: "path", version: 1 });

    vi.setSystemTime(new Date(PATH_NOW.getTime() + 24 * 60 * 60 * 1000));

    await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });

    const block = foundRow(
      await db.query.studySessionBlocks.findFirst({
        where: { id: opening.kind === "lesson" ? opening.blockId : "" },
      }),
    );

    const records = await db.query.studySessions.findMany({
      orderBy: { localDate: "asc" },
      where: { goalId: goal.id },
    });

    expect(block).toMatchObject({ finishedOn: tomorrow, sessionId: first.id, status: "completed" });
    expect(records.map((record) => record.localDate)).toStrictEqual([PATH_TODAY, tomorrow]);
    expect(records[1]?.missions).toMatchObject({ source: "path", version: 1 });
  });
});

async function finishFirstLesson({ capped }: { capped: boolean }) {
  const { chapters, goal, lessons, user } = await pathGoalFixture();
  const first = pick(lessons, 0);

  await startedStop({ goalId: goal.id, stopKey: `lesson:${first.id}` });

  if (capped) {
    await db
      .insert(tables.usageRecords)
      .values(
        Array.from({ length: FREE_LESSON_LIMIT }, () => ({
          countedAt: PATH_NOW,
          createdAt: PATH_NOW,
          kind: "lessonStart" as const,
          targetId: crypto.randomUUID(),
          userId: user.id,
        })),
      );
  }

  const finished = await playLesson({
    lessonId: first.id,
    steps: pick(pick(chapters, 0).rows, 0).steps,
  });

  return finished.status === "completed" ? finished.completion.studyBlock : null;
}

describe("a finish's Up next", () => {
  it("says the lesson cap holds the next lesson once a free learner's lesson starts are used up", async () => {
    setClock();

    const free = await finishFirstLesson({ capped: false });

    expect(free).toMatchObject({ goalNext: { status: "study" }, held: null });

    const capped = await finishFirstLesson({ capped: true });

    expect(capped?.goalNext).toMatchObject({ status: "study" });

    expect(capped?.held).toMatchObject({
      limit: { limit: FREE_LESSON_LIMIT, resource: "lessonStart", tier: "free" },
      status: "limitReached",
    });
  });
});
