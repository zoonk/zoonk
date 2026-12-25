import { db, foundRow } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { changeGoalPath } from "../plans/change-goal-plan";
import { PATH_NOW, PATH_ZONE, pathGoalFixture, pick, settleItems } from "./_test-utils/path-goal";
import { playLesson, readNext } from "./_test-utils/play-stop";

const THURSDAY = new Date("2026-10-01T12:00:00Z");

/** Three blocks of three lessons of one chapter: practice, practice, then the stage's fight. */
async function threeBlocks() {
  freezeClock();
  vi.setSystemTime(PATH_NOW);

  return pathGoalFixture({ chapters: [{ lessons: 9, title: "Algebra" }] });
}

function kinds(next: Awaited<ReturnType<typeof readNext>>) {
  return next.block.stops.map((stop) => stop.kind);
}

describe("the practice a learner chooses", () => {
  it("passes over the block's practice while it's off, and brings it back to the blocks ahead once the choice ends", async () => {
    const { chapters, goal, items } = await threeBlocks();
    const practice = pick(items, 3);

    expect(practice.kind).toBe("practice");

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: {
          operations: [{ amount: "off", kind: "setPractice", until: "2026-09-30" }],
          timeZone: PATH_ZONE,
        },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(readNext(goal.id).then(kinds)).resolves.toStrictEqual([
      "lesson",
      "lesson",
      "lesson",
    ]);

    await settleItems({ ids: items.slice(0, 2).map(({ id }) => id) });
    const third = pick(pick(chapters, 0).rows, 2);
    await playLesson({ lessonId: third.lesson.id, steps: third.steps });

    await expect(
      db.query.planItems.findFirst({ where: { id: practice.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "skipped" });

    const after = await readNext(goal.id);

    expect(after.nextKey).toBe(`lesson:${pick(items, 4).lessonId}`);
    expect(kinds(after)).toStrictEqual(["lesson", "lesson", "lesson"]);

    vi.setSystemTime(THURSDAY);
    const thursday = await readNext(goal.id);

    expect(thursday.nextKey).toBe(`lesson:${pick(items, 4).lessonId}`);
    expect(kinds(thursday)).toStrictEqual(["lesson", "lesson", "lesson", "practice"]);
  });

  it("keeps the practice after every second block with less practice", async () => {
    const { goal, items } = await threeBlocks();

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ amount: "less", kind: "setPractice", until: null }] },
    });

    expect(kinds(await readNext(goal.id))).toStrictEqual(["lesson", "lesson", "lesson"]);

    await settleItems({ ids: items.slice(0, 3).map(({ id }) => id) });
    const second = await readNext(goal.id);

    expect(second.nextKey).toBe(`lesson:${pick(items, 4).lessonId}`);
    expect(kinds(second)).toStrictEqual(["lesson", "lesson", "lesson", "practice"]);
  });

  it("leaves the day's review out while the learner has it off", async () => {
    const { goal, items } = await threeBlocks();
    await settleItems({ ids: [pick(items, 0).id] });

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ kind: "setReview", off: true, until: null }] },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ review: null });
  });
});
