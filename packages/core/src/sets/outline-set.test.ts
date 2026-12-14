import { prisma } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { playLesson, startedStop } from "./_test-utils/play-stop";
import {
  SET_NOW,
  SET_ZONE,
  findOpenSet,
  finishedSets,
  pick,
  setGoalFixture,
} from "./_test-utils/set-goal";
import { ensureOpenSetFor } from "./ensure-open-set-for";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";

async function shortSet({
  count,
  previous = 0,
  size = 6,
}: {
  count: number;
  previous?: number;
  size?: number;
}) {
  freezeClock();
  vi.setSystemTime(SET_NOW);

  const { chapters, goal, items, lessons } = await setGoalFixture({
    chapters: [{ lessons: size, title: "How shares work" }],
  });

  const owner = { goalId: goal.id, userId: goal.userId };
  const where = { id: pick(items, count).id };
  await prisma.planItem.update({ data: { lessonId: null }, where });
  await finishedSets({ count: previous, goalId: goal.id });
  await ensureOpenSetFor(owner);

  const outline = () =>
    prisma.planItem.update({ data: { lessonId: pick(lessons, count).id }, where });

  const start = (index: number) =>
    startedStop({ goalId: goal.id, stopKey: `lesson:${pick(lessons, index).id}` });

  const first = pick(pick(chapters, 0).rows, 0);
  return { first, goalId: goal.id, lessons, outline, owner, start };
}

describe("an outline arriving during a set", () => {
  it("adds the third lesson once and resumes the second with the first still done", async () => {
    const { first, goalId, lessons, outline, owner, start } = await shortSet({ count: 2 });
    await start(0);
    await playLesson({ lessonId: first.lesson.id, steps: first.steps });
    const { next, stop } = await start(1);
    const before = await findOpenSet(goalId);

    expect(before?.stops).toHaveLength(2);

    await outline();
    await Promise.all([ensureOpenSetFor(owner), ensureOpenSetFor(owner)]);
    const after = await findOpenSet(goalId);

    expect(after?.stops).toHaveLength(3);
    expect(after?.stops.slice(0, 2)).toStrictEqual(before?.stops);
    expect(after?.stops[2]?.lessonId).toBe(pick(lessons, 2).id);

    await expect(getGoalNext({ goalId, timeZone: SET_ZONE })).resolves.toMatchObject({
      next: {
        nextKey: next.nextKey,
        set: { id: next.set.id, stops: [{ status: "done" }, stop, { status: "todo" }] },
      },
    });

    await expect(start(1)).resolves.toMatchObject({ stop: { blockId: stop.blockId } });
  });

  it("keeps a fourth lesson with its phase and ends on its challenge", async () => {
    const { goalId, lessons, outline, owner } = await shortSet({ count: 1, previous: 2, size: 4 });
    const before = await findOpenSet(goalId);

    expect(before?.stops.map((stop) => stop.kind)).toStrictEqual(["lesson", "trickster"]);

    await outline();
    await ensureOpenSetFor(owner);
    const after = await findOpenSet(goalId);

    expect(after?.stops).toMatchObject([
      ...lessons.map(({ id }) => ({ lessonId: id })),
      { key: "boss:0", kind: "phaseEvent" },
    ]);
  });

  it("leaves the closing practice in place once the last lesson is done", async () => {
    const { first, goalId, outline, owner, start } = await shortSet({ count: 1, previous: 1 });
    await start(0);
    await playLesson({ lessonId: first.lesson.id, steps: first.steps });
    const before = await findOpenSet(goalId);

    expect(before?.stops).toMatchObject([{ status: "done" }, { kind: "practice", status: "todo" }]);

    await outline();
    await ensureOpenSetFor(owner);

    await expect(findOpenSet(goalId)).resolves.toStrictEqual(before);

    const setId = pick(before?.stops ?? [], 0).setId;
    await skipStop({ goalId, setId, stopKey: "practice", timeZone: SET_ZONE });

    const readSet = () =>
      prisma.goalSet.findUniqueOrThrow({
        include: { stops: { orderBy: { position: "asc" } } },
        where: { id: setId },
      });

    const finished = await readSet();

    expect(finished.finishedAt).toBeTruthy();

    await ensureOpenSetFor(owner);

    await expect(readSet()).resolves.toStrictEqual(finished);
  });
});
