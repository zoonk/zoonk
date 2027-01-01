import { db, foundRow } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { mockSession } from "../_test-utils/mock-session";
import { PATH_NOW, pathGoalFixture, pick, settleItems } from "../stops/_test-utils/path-goal";
import { readNext, skippedStop } from "../stops/_test-utils/play-stop";
import { addBackToPlan } from "./add-back-to-plan";
import { changeGoalPath } from "./change-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

async function readPlan(goalId: string) {
  const result = await getGoalPath(goalId);

  if (result.status !== "ready") {
    throw new Error("Expected the goal's plan");
  }

  return result.plan;
}

function readStatuses(goalId: string) {
  return db.query.planItems
    .findMany({ orderBy: { position: "asc" }, where: { kind: "lesson", plan: { goalId } } })
    .then((items) => new Map(items.map(({ lessonId, status }) => [lessonId, status])));
}

describe(addBackToPlan, () => {
  it("undoes a skipped lesson in its place, once however often it's sent, through a rebuild", async () => {
    freezeClock(PATH_NOW);
    const { goal, lessons } = await pathGoalFixture();
    const key = `lesson:${pick(lessons, 0).id}`;
    const before = await readNext(goal.id);

    await skippedStop({ goalId: goal.id, stopKey: key });

    await expect(readPlan(goal.id)).resolves.toMatchObject({
      skipped: { lessons: 1, rows: [{ items: [], key, kind: "lesson", lessons: 1 }] },
    });

    const add = () => addBackToPlan({ goalId: goal.id, key });

    await expect(Promise.all([add(), add()])).resolves.toStrictEqual([
      { onboardingMissions: null, status: "applied" },
      { onboardingMissions: null, status: "applied" },
    ]);

    await refreshGoalPath({ goalId: goal.id });

    const after = await readNext(goal.id);

    expect(after.nextKey).toBe(key);
    expect(after.stage).toMatchObject({ lessonsTotal: before.stage?.lessonsTotal });

    expect(after.block.stops.map((stop) => stop.key)).toStrictEqual(
      before.block.stops.map((stop) => stop.key),
    );

    await expect(readPlan(goal.id)).resolves.toMatchObject({ skipped: { lessons: 0, rows: [] } });
  });

  it("brings a chapter back whole, or one lesson of it", async () => {
    freezeClock(PATH_NOW);

    const { goal, items, lessons } = await pathGoalFixture({
      chapters: [
        { lessons: 3, title: "Known" },
        { lessons: 9, title: "Next" },
      ],
    });

    await settleItems({ ids: items.slice(0, 3).map(({ id }) => id), status: "testedOut" });
    await refreshGoalPath({ goalId: goal.id });

    const plan = await readPlan(goal.id);
    const [row] = plan.skipped.rows;
    const known = lessons.slice(0, 3).map(({ id }) => id);

    expect(row).toMatchObject({
      items: known.map((id) => ({ key: `lesson:${id}` })),
      kind: "chapter",
      lessons: 3,
      title: "Known",
    });

    await addBackToPlan({ goalId: goal.id, key: `lesson:${known[1]}` });

    const one = await readStatuses(goal.id);

    expect(known.map((id) => one.get(id))).toStrictEqual(["testedOut", "todo", "testedOut"]);

    await expect(readNext(goal.id)).resolves.toMatchObject({
      block: { stops: [{ status: "known" }, { status: "todo" }] },
      nextKey: `lesson:${known[1]}`,
    });

    await settleItems({ ids: [pick(items, 1).id], status: "testedOut" });
    await refreshGoalPath({ goalId: goal.id });
    await addBackToPlan({ goalId: goal.id, key: row?.key ?? "" });
    await refreshGoalPath({ goalId: goal.id });

    const whole = await readStatuses(goal.id);

    expect(known.map((id) => whole.get(id))).toStrictEqual(["todo", "todo", "todo"]);

    await settleItems({ ids: items.slice(0, 3).map(({ id }) => id), status: "testedOut" });
    await refreshGoalPath({ goalId: goal.id });
    await addBackToPlan({ goalId: goal.id, key: `lesson:${known[0]}`, scope: "topic" });

    const together = await readStatuses(goal.id);

    expect(known.map((id) => together.get(id))).toStrictEqual(["todo", "todo", "todo"]);
  });

  it("brings a subject back as it was left out, through a rebuild", async () => {
    freezeClock(PATH_NOW);

    const { goal, lessons } = await pathGoalFixture({
      chapters: [
        { area: "History", lessons: 6, title: "History" },
        { area: "Law", lessons: 6, title: "Law" },
      ],
      goal: { kind: "exam" },
    });

    const before = await readStatuses(goal.id);

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ areas: ["Law"], kind: "skipAreas" }] },
    });

    const without = await readPlan(goal.id);

    expect(without.skipped.rows).toMatchObject([{ kind: "subject", lessons: 6, title: "Law" }]);
    expect(without.numbers.total).toBe(6);

    await addBackToPlan({ goalId: goal.id, key: pick(without.skipped.rows, 0).key });
    await refreshGoalPath({ goalId: goal.id });

    await expect(readStatuses(goal.id)).resolves.toStrictEqual(before);
    expect(before.size).toBe(lessons.length);
  });

  it("changes nothing for another learner, or for a key that's no longer left out", async () => {
    const { goal, lessons, plan } = await pathGoalFixture();
    const other = await userFixture();
    const key = `lesson:${pick(lessons, 0).id}`;

    await expect(addBackToPlan({ goalId: goal.id, key })).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "applied",
    });

    mockSession(other.id);

    await expect(addBackToPlan({ goalId: goal.id, key })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ version: plan.version });
  });
});
