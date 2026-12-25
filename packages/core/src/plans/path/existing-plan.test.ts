import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../_test-utils/plan-library";
import { createGoalPath } from "../create-goal-plan";
import { refreshGoalPath } from "../refresh-goal-path";
import { readPathItems } from "./path-items";

describe("a path projected from a plan saved before stages", () => {
  it("holds what the plan dropped, never a withdrawn lesson, without writing", async () => {
    const { id: userId } = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 4 }] });
    const { goal } = await unplannedGoalFixture({ userId });
    const goalId = goal.id;

    await createGoalPath({ goalId, graph: library.graph });

    const plan = foundRow(
      await db.query.plans.findFirst({
        where: { goalId },
        with: {
          items: {
            orderBy: { position: "asc" },
            where: { kind: "lesson", lessonId: { isNotNull: true }, status: "todo" },
          },
        },
      }),
    );

    const [withdrawn, dropped] = plan.items.slice(-2);

    if (!withdrawn?.lessonId || !dropped?.lessonId) {
      throw new Error("The dated seed plan needs two unstudied lessons.");
    }

    const oldKey = "path:earlier";
    const oldDate = new Date("2020-09-29");

    await db.transaction(async (tx) => {
      await tx
        .update(tables.plans)
        .set({ inputsKey: oldKey })
        .where(eq(tables.plans.id, plan.id))
        .returning()
        .then(foundRow);

      await tx
        .update(tables.lessons)
        .set({ setAsideAt: oldDate })
        .where(eq(tables.lessons.id, foundRow(withdrawn.lessonId)))
        .returning()
        .then(foundRow);

      await tx
        .delete(tables.planItems)
        .where(eq(tables.planItems.id, dropped.id))
        .returning()
        .then(foundRow);
    });

    await db
      .insert(tables.planChanges)
      .values({
        kind: "edited",
        payload: { operations: [{ kind: "setTargetDate", targetDate: null }] },
        planId: plan.id,
        reason: "Study time",
        status: "proposed",
      });

    mockSession(userId);

    const { result: projection, writes } = await countDatabaseStatements(() =>
      readPathItems(userId, goalId),
    );

    expect(writes).toBe(0);

    expect(projection).toContainEqual(
      expect.objectContaining({ id: null, lessonId: dropped.lessonId }),
    );

    const beforeSave = foundRow(await db.query.plans.findFirst({ where: { goalId } }));

    expect(beforeSave.inputsKey).toBe(oldKey);
    expect(projection?.some(({ lessonId }) => lessonId === withdrawn.lessonId)).toBe(false);

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    const saved = foundRow(
      await db.query.plans.findFirst({
        where: { goalId },
        with: {
          changes: { where: { reason: "Study time" } },
          items: { orderBy: { position: "asc" } },
        },
      }),
    );

    expect(saved.inputsKey).toMatch(/^stages:/u);
    expect(saved.changes[0]?.status).toBe("replaced");

    expect(saved.items.some(({ lessonId }) => lessonId === dropped.lessonId)).toBe(true);

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "unchanged" });
  });

  it("cuts a known topic's one row into blocks and keeps every lesson of it", async () => {
    const { id: userId } = await userFixture();

    const library = await planLibraryFixture({
      skills: [{ lessons: 2 }, { lessons: 0, size: 10 }],
    });

    const { goal, plan } = await unplannedGoalFixture({ userId });
    const goalId = goal.id;
    const skillId = foundRow(library.skills[1]).id;

    await createGoalPath({ goalId, graph: library.graph });
    await db.delete(tables.planItems).where(matching.planItems({ planId: plan.id, skillId }));

    const old = foundRow(
      await db
        .insert(tables.planItems)
        .values({
          kind: "lesson",
          lessons: 10,
          planId: plan.id,
          position: 999,
          skillId,
          status: "testedOut",
          titleSnapshot: "",
        })
        .returning(),
    );

    await db
      .update(tables.plans)
      .set({ inputsKey: "path:earlier" })
      .where(eq(tables.plans.id, plan.id));

    const readTopic = () =>
      db.query.planItems.findMany({
        columns: { facts: true, id: true, lessons: true },
        orderBy: { position: "asc" },
        where: { planId: plan.id, skillId },
      });

    await refreshGoalPath({ goalId });

    const topic = await readTopic();

    expect(topic.map((item) => item.lessons)).toStrictEqual([4, 3, 3]);
    expect(topic[0]?.id).toBe(old.id);

    const [first] = library.lessons;

    await db
      .update(tables.lessons)
      .set({ setAsideAt: new Date("2020-09-29") })
      .where(eq(tables.lessons.id, foundRow(first).id));

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });
    await expect(readTopic()).resolves.toStrictEqual(topic);
  });
});
