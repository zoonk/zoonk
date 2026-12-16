import { prisma } from "@zoonk/db";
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
  answerLessonCheck,
  expectSet,
  playLesson,
  readSetId,
  startedStop,
} from "./_test-utils/play-stop";
import {
  SET_NOW,
  SET_TODAY,
  SET_ZONE,
  findOpenSet,
  pick,
  setGoalFixture,
} from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

function setClock() {
  freezeClock();
  vi.setSystemTime(SET_NOW);
}

describe(startStop, () => {
  it("opens a goal's set once when two starts arrive together, and both get the same set", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const read = await getGoalNext({ goalId: goal.id });
    const setId = expectSet(read.status === "ready" ? read.next : undefined).set.id;
    const start = () => startStop({ goalId: goal.id, setId, stopKey, timeZone: SET_ZONE });
    const results = await Promise.all([start(), start()]);
    const sets = await prisma.goalSet.findMany({ where: { goalId: goal.id } });

    expect(results.map((result) => result.status)).toStrictEqual(["started", "started"]);
    expect(sets).toHaveLength(1);

    const [first, second] = results.map((result) => (result.status === "started" ? result : null));

    expect(first?.opening).toStrictEqual(second?.opening);
    expect(expectSet(first?.next).set.id).toBe(sets[0]?.id);
    expect(expectSet(second?.next).set.id).toBe(sets[0]?.id);

    await expect(
      prisma.studySessionBlock.count({ where: { session: { goalId: goal.id } } }),
    ).resolves.toBe(1);
  });

  it("counts a first lesson finished before any set as the first set's first stop", async () => {
    setClock();
    const { chapters, goal, lessons } = await setGoalFixture();
    const [first, second, third] = lessons.map(({ id }) => `lesson:${id}`);

    await prisma.goal.update({
      data: { openingLessonId: pick(lessons, 0).id },
      where: { id: goal.id },
    });

    await playLesson({
      lessonId: pick(lessons, 0).id,
      steps: pick(pick(chapters, 0).rows, 0).steps,
    });

    const before = await getGoalNext({ goalId: goal.id, timeZone: SET_ZONE });
    const shown = expectSet(before.status === "ready" ? before.next : undefined);

    expect(shown.nextKey).toBe(second);

    expect(shown.set.stops.slice(0, 3).map(({ key, status }) => [key, status])).toStrictEqual([
      [first, "done"],
      [second, "todo"],
      [third, "todo"],
    ]);

    await startedStop({ goalId: goal.id, stopKey: second ?? "" });

    const saved = await prisma.goalSetStop.findFirstOrThrow({
      where: { key: first, set: { goalId: goal.id } },
    });

    expect(saved).toMatchObject({ finishedAt: SET_NOW, position: 0, status: "done" });
    expect(saved.brainPower).toBeGreaterThan(0);
  });

  it("starts a lesson as a block of the day's record and reads it as under way", async () => {
    setClock();
    const { goal, items, lessons } = await setGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { next, opening, stop } = await startedStop({ goalId: goal.id, stopKey });

    const block = await prisma.studySessionBlock.findFirstOrThrow({
      include: { session: true },
      where: { session: { goalId: goal.id } },
    });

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
      session: { localDate: SET_TODAY, userId: goal.userId },
      status: "active",
    });

    expect(block.payload).toMatchObject({ planItemId: items[0]?.id, planItemKey: stopKey });
    expect(stop).toMatchObject({ blockId: block.id, key: stopKey, status: "active" });
    expect(next.nextKey).toBe(stopKey);
    expect(next.set.stops.map((shown) => shown.status)).toStrictEqual(["active", "todo", "todo"]);

    const again = await startedStop({ goalId: goal.id, setId: next.set.id, stopKey });

    expect(again.opening).toStrictEqual(opening);
  });

  it("answers changed with what's there for a set or a stop the goal no longer holds", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const stale = { goalId: goal.id, setId: crypto.randomUUID(), stopKey, timeZone: SET_ZONE };

    await expect(startStop(stale)).resolves.toMatchObject({
      next: { nextKey: stopKey },
      status: "changed",
    });

    await expect(
      startStop({ ...stale, setId: await readSetId(goal.id), stopKey: `lesson:${lessons[5]?.id}` }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(
      startStop({ ...stale, setId: await readSetId(goal.id), stopKey: "review:2026-09-29" }),
    ).resolves.toMatchObject({ status: "changed" });

    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });

  it("asks for a lesson that isn't written before it opens, claims or creates anything", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();

    await prisma.lesson.update({
      data: { contentStatus: "pending" },
      where: { id: lessons[0]?.id },
    });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: `lesson:${lessons[0]?.id}`,
        timeZone: SET_ZONE,
      }),
    ).resolves.toStrictEqual({
      status: "writingNeeded",
      writing: { kind: "lesson", lessonId: lessons[0]?.id },
    });

    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(0);
    await expect(prisma.studySession.count({ where: { goalId: goal.id } })).resolves.toBe(0);
    await expect(prisma.usageRecord.count({ where: { userId: goal.userId } })).resolves.toBe(0);
  });

  it("starts nothing for another learner, or for a goal that isn't active", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();
    const other = await userFixture();

    const input = {
      goalId: goal.id,
      setId: await readSetId(goal.id),
      stopKey: `lesson:${lessons[0]?.id}`,
      timeZone: SET_ZONE,
    };

    mockSession(other.id);

    await expect(startStop(input)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(goal.userId);
    await prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } });

    await expect(startStop(input)).resolves.toStrictEqual({ status: "goalNotActive" });
    await expect(prisma.goalSet.count({ where: { goalId: goal.id } })).resolves.toBe(0);
  });
});

describe("a lesson's ring", () => {
  it("fills with the answers of the lesson's own run, never with another lesson's from the same session", async () => {
    setClock();
    const { chapters, goal, lessons } = await setGoalFixture();
    const [first, second] = [pick(lessons, 0), pick(lessons, 1)];
    const read = await getGoalNext({ goalId: goal.id });
    const setId = expectSet(read.status === "ready" ? read.next : undefined).set.id;
    const steps = (index: number) => pick(pick(chapters, 0).rows, index).steps;

    const started = await startedStop({ goalId: goal.id, setId, stopKey: `lesson:${first.id}` });
    const sessionId = started.opening.kind === "lesson" ? started.opening.sessionId : undefined;

    await playLesson({ lessonId: first.id, sessionId, steps: steps(0) });
    await startedStop({ goalId: goal.id, setId, stopKey: `lesson:${second.id}` });

    const ring = async () => {
      const next = await getGoalNext({ goalId: goal.id });
      const shown = expectSet(next.status === "ready" ? next.next : undefined);
      return shown.set.stops.find((stop) => stop.lessonId === second.id)?.answeredShare;
    };

    await expect(ring()).resolves.toBe(0);

    const opened = await startLibraryLesson({
      input: { studySessionId: sessionId, timeZone: SET_ZONE },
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
  });
});

describe("finishing a stop", () => {
  it("marks a finished lesson's stop done with the day it was finished on", async () => {
    setClock();
    const { chapters, goal, items, lessons } = await setGoalFixture();
    const [first] = chapters[0]?.rows ?? [];
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { opening } = await startedStop({ goalId: goal.id, stopKey });

    await playLesson({ lessonId: lessons[0]?.id ?? "", steps: first?.steps ?? [] });

    const set = await findOpenSet(goal.id);
    const blockId = opening.kind === "lesson" ? opening.blockId : "";

    expect(set?.stops.map((stop) => stop.status)).toStrictEqual(["done", "todo", "todo"]);
    expect(set?.stops[0]).toMatchObject({ blockId, finishedAt: SET_NOW });

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } }),
    ).resolves.toMatchObject({ finishedOn: SET_TODAY, status: "completed" });

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: items[0]?.id } }),
    ).resolves.toMatchObject({ status: "done" });

    const next = await getGoalNext({ goalId: goal.id });

    expect(next).toMatchObject({ next: { nextKey: `lesson:${lessons[1]?.id}` } });
  });

  it("finishes the set with its last stop and opens the next one in the same write", async () => {
    setClock();
    const { chapters, goal, lessons } = await setGoalFixture();
    const rows = chapters[0]?.rows ?? [];
    const opened: (string | null)[] = [];

    for (const [index, lesson] of lessons.slice(0, 3).entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      const { next } = await startedStop({ goalId: goal.id, stopKey: `lesson:${lesson.id}` });

      opened.push(next.set.id);
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await playLesson({ lessonId: lesson.id, steps: rows[index]?.steps ?? [] });
    }

    const sets = await prisma.goalSet.findMany({
      include: { stops: { orderBy: { position: "asc" } } },
      orderBy: { number: "asc" },
      where: { goalId: goal.id },
    });

    expect(sets).toHaveLength(2);
    expect(sets[0]).toMatchObject({ finishedAt: SET_NOW, number: 1, title: "How shares work" });
    expect(sets[0]?.stops.map((stop) => stop.status)).toStrictEqual(["done", "done", "done"]);
    expect(sets[1]).toMatchObject({ finishedAt: null, number: 2, openedAt: SET_NOW });

    expect(sets[1]?.stops.map((stop) => stop.key)).toStrictEqual([
      ...lessons.slice(3, 6).map((lesson) => `lesson:${lesson.id}`),
      "practice",
    ]);

    const next = await getGoalNext({ goalId: goal.id });

    expect(next).toMatchObject({
      next: {
        following: { lessons: 3, title: "Picking dividend payers" },
        nextKey: `lesson:${lessons[3]?.id}`,
        set: { id: sets[1]?.id },
      },
    });
  });
});

describe("a finish whose next lessons are still being prepared", () => {
  it("opens no set yet, and its set's line still runs on to the next lesson", async () => {
    setClock();
    const { chapters, goal, items, lessons } = await setGoalFixture();
    const rows = chapters[0]?.rows ?? [];

    await prisma.planItem.update({ data: { lessonId: null }, where: { id: items[3]?.id } });

    let setId: string | undefined;
    let blockId = "";

    for (const [index, lesson] of lessons.slice(0, 3).entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      const { next, opening } = await startedStop({
        goalId: goal.id,
        setId,
        stopKey: `lesson:${lesson.id}`,
      });

      setId = next.set.id;
      blockId = opening.kind === "lesson" ? opening.blockId : "";
      // oxlint-disable-next-line no-await-in-loop -- One lesson at a time, as a learner plays them.
      await playLesson({ lessonId: lesson.id, steps: rows[index]?.steps ?? [] });
    }

    await expect(findOpenSet(goal.id)).resolves.toBeNull();

    await expect(
      prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } }),
    ).resolves.toMatchObject({
      payload: { storyFacts: { finishedSet: { lessonsDone: 3, nextKind: "lesson", setId } } },
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { status: "preparing" },
    });
  });
});

describe("a lesson withdrawn after its set opened", () => {
  it("is passed over on its start, so the set moves on to its next lesson", async () => {
    setClock();
    const { goal, lessons } = await setGoalFixture();

    await prisma.lesson.update({
      data: { contentStatus: "failed", setAsideAt: SET_NOW },
      where: { id: lessons[0]?.id },
    });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: `lesson:${lessons[0]?.id}`,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({
      next: {
        nextKey: `lesson:${lessons[1]?.id}`,
        set: { stops: [{ status: "skipped" }, {}, {}] },
      },
      status: "changed",
    });
  });

  it("leaves the path with its stop, so the next set never offers it again", async () => {
    setClock();

    const { goal, lessons } = await setGoalFixture({ chapters: [{ lessons: 1, title: "One" }] });
    const lessonId = pick(lessons, 0).id;

    await prisma.lesson.update({
      data: { contentStatus: "failed", setAsideAt: SET_NOW },
      where: { id: lessonId },
    });

    await expect(
      startStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: `lesson:${lessonId}`,
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ next: { nextKey: "boss:0" }, status: "changed" });
  });
});

describe("a finish that leaves a goal with nothing to study or to win", () => {
  it("keeps the finished goal with the finished set for its story, and reads the goal as finished", async () => {
    setClock();

    const { chapters, goal, lessons, plan } = await setGoalFixture({
      chapters: [{ lessons: 1, title: "One" }],
    });

    await prisma.planItem.updateMany({
      data: { status: "done" },
      where: { kind: "boss", planId: plan.id },
    });

    const stopKey = `lesson:${lessons[0]?.id}`;
    const { next, opening } = await startedStop({ goalId: goal.id, stopKey });

    await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "lesson" ? opening.blockId : "" },
    });

    expect(block.payload).toMatchObject({
      storyFacts: {
        finishedGoalId: goal.id,
        finishedSet: { lessonsDone: 1, nextKind: null, setId: next.set.id },
      },
    });

    await expect(getGoalNext({ goalId: goal.id })).resolves.toMatchObject({
      next: { status: "finished" },
    });
  });
});

describe("a day's record", () => {
  it("is made with the day's missions by the first start, and a lesson finished the next day counts for that day", async () => {
    setClock();
    const { chapters, goal, lessons } = await setGoalFixture();
    const stopKey = `lesson:${lessons[0]?.id}`;
    const { opening } = await startedStop({ goalId: goal.id, stopKey });
    const tomorrow = new Date(SET_TODAY.getTime() + 24 * 60 * 60 * 1000);

    const first = await prisma.studySession.findUniqueOrThrow({
      where: { id: opening.kind === "lesson" ? opening.sessionId : "" },
    });

    expect(first.localDate).toStrictEqual(SET_TODAY);
    expect(first.missions).toMatchObject({ source: "path", version: 1 });

    vi.setSystemTime(new Date(SET_NOW.getTime() + 24 * 60 * 60 * 1000));

    await playLesson({ lessonId: lessons[0]?.id ?? "", steps: chapters[0]?.rows[0]?.steps ?? [] });

    const block = await prisma.studySessionBlock.findUniqueOrThrow({
      where: { id: opening.kind === "lesson" ? opening.blockId : "" },
    });

    const records = await prisma.studySession.findMany({
      orderBy: { localDate: "asc" },
      where: { goalId: goal.id },
    });

    expect(block).toMatchObject({ finishedOn: tomorrow, sessionId: first.id, status: "completed" });
    expect(records.map((record) => record.localDate)).toStrictEqual([SET_TODAY, tomorrow]);
    expect(records[1]?.missions).toMatchObject({ source: "path", version: 1 });
  });
});

/** Finishes a goal's first lesson, with the free plan's lesson starts used up first when `capped`. */
async function finishFirstLesson({ capped }: { capped: boolean }) {
  const { chapters, goal, lessons, user } = await setGoalFixture();
  const first = pick(lessons, 0);

  await startedStop({ goalId: goal.id, stopKey: `lesson:${first.id}` });

  if (capped) {
    await prisma.usageRecord.createMany({
      data: Array.from({ length: FREE_LESSON_LIMIT }, () => ({
        countedAt: SET_NOW,
        createdAt: SET_NOW,
        kind: "lessonStart" as const,
        targetId: crypto.randomUUID(),
        userId: user.id,
      })),
    });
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

    expect(free).toMatchObject({ goalNext: { status: "set" }, held: null });

    const capped = await finishFirstLesson({ capped: true });

    expect(capped?.goalNext).toMatchObject({ status: "set" });

    expect(capped?.held).toMatchObject({
      limit: { limit: FREE_LESSON_LIMIT, resource: "lessonStart", tier: "free" },
      status: "limitReached",
    });
  });
});
