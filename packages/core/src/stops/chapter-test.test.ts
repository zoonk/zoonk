import { db, eq, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { pickInPlacement } from "../_test-utils/shown-choice";
import { lowGuessTapItems } from "../learner/_test-utils/placement-tap-items";
import { takeTestOut } from "../learner/_test-utils/test-out";
import { finishTestOut } from "../learner/test-out/finish-test-out";
import { completeLibraryLesson } from "../lesson-player/complete-library-lesson";
import { decidePathChange } from "../plans/path/decide-path-change";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { getToday } from "../view-models/today/get-today";
import { PATH_ZONE, pathGoalFixture, pick } from "./_test-utils/path-goal";
import { answerLessonCheck, readNext, startedStop } from "./_test-utils/play-stop";
import { getGoalNext } from "./get-goal-next";
import { startStop } from "./start-stop";

async function chapterTest() {
  const { chapters, goal, user, lessons } = await pathGoalFixture({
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
  const first = pick(before.block.stops, 0);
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

describe("a chapter test with its lessons on Today", () => {
  it("restores the original lessons on Undo after a pass leaves the block with nothing to do", async () => {
    const { before, first, goalId, next, pass } = await chapterTest();
    const { undo } = await pass();

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: next });

    await expect(startStop({ goalId, stopKey: first.key })).resolves.toMatchObject({
      status: "changed",
    });

    await refreshGoalPath({ goalId });

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    const restored = await readNext(goalId);

    expect(restored.block.stops.map((stop) => stop.key)).toStrictEqual(
      before.block.stops.map((stop) => stop.key),
    );
  });

  it("goes on from a lesson under way that the pass covered, whose run still finishes", async () => {
    const { first, goalId, next, pass, row } = await chapterTest();

    await startedStop({ goalId, stopKey: first.key });
    const lessonId = row.lesson.id;
    const runId = await answerLessonCheck({ lessonId, steps: row.steps });
    const { undo } = await pass();

    await expect(readNext(goalId)).resolves.toMatchObject({ nextKey: next });

    await expect(
      completeLibraryLesson({ input: { runId, timeZone: PATH_ZONE }, lessonId }),
    ).resolves.toMatchObject({ status: "completed" });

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
  });

  it("asks for the next lessons when a pass leaves nothing outlined", async () => {
    const { goalId, lessons, pass, userId } = await chapterTest();
    const ids = lessons.slice(4).map(({ id }) => id);

    await db
      .delete(tables.lessonSkills)
      .where(matching.lessonSkills({ lessonId: { in: [...ids] } }));

    await db
      .update(tables.planItems)
      .set({ lessonId: null })
      .where(matching.planItems({ lessonId: { in: [...ids] }, plan: { goalId } }));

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
    const { goalId, next, pass } = await chapterTest();
    const { retry, undo } = await pass();
    const { stop } = await startedStop({ goalId, stopKey: next });
    await retry();

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    await expect(startedStop({ goalId, stopKey: next })).resolves.toMatchObject({
      stop: { blockId: stop.blockId, status: "active" },
    });
  });

  it("keeps a requested replay when a pass covers the last new lessons", async () => {
    const { goalId, lessons, pass } = await chapterTest();
    const lessonId = pick(lessons, 4).id;

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(
        matching.planItems({
          lessonId: { in: lessons.slice(4).map(({ id }) => id) },
          plan: { goalId },
        }),
      );

    await db
      .update(tables.plans)
      .set({
        settings: {
          lessonRedos: [
            { from: "2026-09-30", id: "again", lessonId, minutes: 4, status: "pending" },
          ],
        },
      })
      .where(eq(tables.plans.goalId, goalId));

    const stopKey = "redo:again";

    await expect(readNext(goalId)).resolves.toMatchObject({ returning: { key: stopKey } });

    const { undo } = await pass();
    await refreshGoalPath({ goalId });

    await expect(readNext(goalId)).resolves.toMatchObject({ returning: { key: stopKey } });

    const { stop } = await startedStop({ goalId, stopKey });

    await expect(undo()).resolves.toMatchObject({ status: "updated" });

    await expect(readNext(goalId)).resolves.toMatchObject({
      returning: { blockId: stop.blockId, key: stopKey, status: "active" },
    });
  });
});
