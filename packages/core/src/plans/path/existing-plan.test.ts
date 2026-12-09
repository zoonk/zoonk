import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { planLibraryFixture, unplannedGoalFixture } from "../_test-utils/plan-library";
import { createGoalPath } from "../create-goal-plan";
import { refreshGoalPath } from "../refresh-goal-path";
import { readPathItems } from "./path-items";

describe("a path projected from an existing dated plan", () => {
  it("projects work left aside or dropped for time without writing", async () => {
    const { id: userId } = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 4 }] });
    const { goal } = await unplannedGoalFixture({ userId });
    const goalId = goal.id;

    await createGoalPath({ goalId, graph: library.graph });

    const plan = await prisma.plan.findUniqueOrThrow({
      include: {
        items: {
          orderBy: { position: "asc" },
          where: { kind: "lesson", lessonId: { not: null }, status: "todo" },
        },
      },
      where: { goalId },
    });

    const [setAside, withdrawn, dropped] = plan.items.slice(-3);

    if (!setAside?.lessonId || !withdrawn?.lessonId || !dropped?.lessonId) {
      throw new Error("The dated seed plan needs two unstudied lessons.");
    }

    const oldKey = "dated-layout";
    const oldDate = new Date("2020-09-29");

    await prisma.$transaction([
      prisma.plan.update({ data: { inputsKey: oldKey }, where: { id: plan.id } }),
      prisma.planItem.updateMany({
        data: { scheduledFor: oldDate, status: "skipped" },
        where: { id: { in: [setAside.id, withdrawn.id] } },
      }),
      prisma.lesson.update({ data: { setAsideAt: oldDate }, where: { id: withdrawn.lessonId } }),
      prisma.planItem.delete({ where: { id: dropped.id } }),
    ]);

    await prisma.planChange.create({
      data: {
        kind: "edited",
        payload: { operations: [{ kind: "setDailyMinutes", minutes: 30 }] },
        planId: plan.id,
        reason: "Study time",
        status: "proposed",
      },
    });

    const { result: projection, writes } = await countDatabaseStatements(() =>
      readPathItems(userId, goalId),
    );

    expect(writes).toBe(0);
    expect(projection).toContainEqual(expect.objectContaining({ id: setAside.id, status: "todo" }));

    expect(projection).toContainEqual(
      expect.objectContaining({ id: null, lessonId: dropped.lessonId }),
    );

    const beforeSave = await prisma.plan.findUniqueOrThrow({ where: { goalId } });

    expect(beforeSave.inputsKey).toBe(oldKey);
    expect(projection?.some(({ lessonId }) => lessonId === withdrawn.lessonId)).toBe(false);

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });

    const saved = await prisma.plan.findUniqueOrThrow({
      include: {
        changes: { where: { reason: "Study time" } },
        items: { orderBy: { position: "asc" } },
      },
      where: { goalId },
    });

    expect(saved.inputsKey).toMatch(/^path:/u);
    expect(saved.changes[0]?.status).toBe("replaced");

    expect(saved.items.find(({ id }) => id === setAside.id)?.status).toBe("todo");
    expect(saved.items.some(({ lessonId }) => lessonId === dropped.lessonId)).toBe(true);

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "unchanged" });
  });
});
