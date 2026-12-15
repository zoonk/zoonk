import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { pickInPlacement } from "../_test-utils/shown-choice";
import { lowGuessTapItems } from "../learner/_test-utils/placement-tap-items";
import { takeTestOut } from "../learner/_test-utils/test-out";
import { finishTestOut } from "../learner/test-out/finish-test-out";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { decidePathChange } from "../plans/decide-plan-change";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { getToday } from "../view-models/today/get-today";
import { answerLessonCheck, expectSet, startedStop } from "./_test-utils/play-stop";
import { SET_ZONE, pick, setGoalFixture } from "./_test-utils/set-goal";
import { ensureOpenSetFor } from "./ensure-open-set-for";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

async function chapterTest() {
  const { chapters, goal, user, lessons } = await setGoalFixture({
    chapters: [
      { lessons: 4, title: "Shares" },
      { lessons: 5, title: "Bonds" },
    ],
  });

  const goalId = goal.id;
  const { chapter, rows } = pick(chapters, 0);
  const taps = await Promise.all(rows.map(({ skill }) => lowGuessTapItems(skill.id)));
  const right = new Map(taps.flat().map(({ answer, item }) => [item.id, answer]));
  const before = await readNext(goalId);
  const first = pick(before.set.stops, 0);
  const next = `lesson:${pick(lessons, 4).id}`;

  async function pass() {
    const { finished, testOut } = await takeTestOut({
      answer: ({ itemId }) => right.get(itemId) ?? pickInPlacement({ itemId }),
      goalId,
      scope: { chapterId: chapter.id },
    });

    const changeId = finished.status === "ready" ? finished.testOut.result?.changeId : null;

    if (!changeId) {
      throw new Error("Expected an undoable chapter pass");
    }

    return {
      retry: () => finishTestOut({ goalId, testOutId: testOut.id }),
      undo: () => decidePathChange({ changeId, decision: { status: "undone" }, goalId }),
    };
  }

  return { before, first, goalId, lessons, next, pass, row: pick(rows, 0), userId: user.id };
}

describe("a chapter test with a set on Today", () => {
  it("restores the original lessons on Undo after a pass replaces the whole prepared set", async () => {
    const { before, first, goalId, next, pass, userId } = await chapterTest();
    await ensureOpenSetFor({ goalId, userId });
    const { undo } = await pass();

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: next });

    await expect(
      startStop({ goalId, setId: before.set.id, stopKey: first.key }),
    ).resolves.toMatchObject({ status: "changed" });

    await refreshGoalPath({ goalId });

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    const restored = await readNext(goalId);

    expect(restored.set.stops.map((stop) => stop.key)).toStrictEqual(
      before.set.stops.map((stop) => stop.key),
    );
  });

  it("keeps the answered lesson open and finishes it with the other lessons known", async () => {
    const { first, goalId, pass, row } = await chapterTest();
    const { stop } = await startedStop({ goalId, stopKey: first.key });
    const lessonId = row.lesson.id;
    const runId = await answerLessonCheck({ lessonId, steps: row.steps });
    const { undo } = await pass();
    const after = await readNext(goalId);

    expect(after.set.stops.map(({ status }) => status)).toStrictEqual([
      "active",
      "known",
      "known",
      "known",
    ]);

    expect(after.set.stops[0]).toMatchObject({ answeredShare: 1, blockId: stop.blockId });

    await expect(startedStop({ goalId, stopKey: first.key })).resolves.toMatchObject({
      stop: { blockId: stop.blockId },
    });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: SET_ZONE }, lessonId }),
    ).resolves.toMatchObject({ status: "completed" });

    await expect(
      prisma.goalSetStop.findUnique({ where: { blockId: stop.blockId! } }),
    ).resolves.toMatchObject({ status: "done" });

    const credit = {
      today: {
        missions: expect.arrayContaining([
          expect.objectContaining({ kind: "somethingNew", status: "done" }),
        ]),
      },
    };

    await expect(getToday({ goalId })).resolves.toMatchObject(credit);
    await expect(undo()).resolves.toMatchObject({ status: "updated" });
    await expect(getToday({ goalId })).resolves.toMatchObject(credit);

    const restored = await readNext(goalId);

    expect(restored.set.stops[0]?.key).toBe(after.set.stops[1]?.key);
  });

  it("asks for the next lessons when a pass leaves an untouched set without an outline", async () => {
    const { goalId, lessons, pass, userId } = await chapterTest();
    const ids = lessons.slice(4).map(({ id }) => id);
    await prisma.lessonSkill.deleteMany({ where: { lessonId: { in: ids } } });
    await ensureOpenSetFor({ goalId, userId });

    await prisma.planItem.updateMany({
      data: { lessonId: null },
      where: { lessonId: { in: ids }, plan: { goalId } },
    });

    await pass();

    await expect(getGoalNext({ goalId })).resolves.toMatchObject({
      next: { status: "preparing", writing: true },
    });

    await expect(listOwed(userId)).resolves.toContainEqual({
      input: { goalId, lessonsAskedAt: expect.any(Number) },
      key: goalId,
      kind: "prepareGoalLessons",
    });
  });

  it("keeps the next lesson in progress when Finish is retried and the test is undone", async () => {
    const { goalId, next, pass, userId } = await chapterTest();
    await ensureOpenSetFor({ goalId, userId });
    const { retry, undo } = await pass();
    const { stop } = await startedStop({ goalId, stopKey: next });
    await retry();

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    const restored = await readNext(goalId);

    expect(restored.set.stops[0]).toMatchObject({
      blockId: stop.blockId,
      key: next,
      status: "active",
    });
  });

  it("keeps a requested replay when a pass covers the last new lessons", async () => {
    const { goalId, lessons, pass, userId } = await chapterTest();
    const lessonId = pick(lessons, 4).id;

    await prisma.planItem.updateMany({
      data: { completedAt: new Date(), status: "done" },
      where: { lessonId: { in: lessons.slice(4).map(({ id }) => id) }, plan: { goalId } },
    });

    await prisma.plan.update({
      data: {
        settings: {
          lessonRedos: [
            { from: "2026-09-30", id: "again", lessonId, minutes: 4, status: "pending" },
          ],
        },
      },
      where: { goalId },
    });

    await ensureOpenSetFor({ goalId, userId });
    const stopKey = "redo:again";

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: stopKey });

    const { undo } = await pass();
    await refreshGoalPath({ goalId });

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: stopKey });

    const { stop } = await startedStop({ goalId, stopKey });

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    const restored = await readNext(goalId);

    expect(restored.set.stops[0]).toMatchObject({
      blockId: stop.blockId,
      key: stopKey,
      status: "active",
    });
  });
});
