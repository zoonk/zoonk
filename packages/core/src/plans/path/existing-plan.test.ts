import { prisma } from "@zoonk/db";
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

    const plan = await prisma.plan.findUniqueOrThrow({
      include: {
        items: {
          orderBy: { position: "asc" },
          where: { kind: "lesson", lessonId: { not: null }, status: "todo" },
        },
      },
      where: { goalId },
    });

    const [withdrawn, dropped] = plan.items.slice(-2);

    if (!withdrawn?.lessonId || !dropped?.lessonId) {
      throw new Error("The dated seed plan needs two unstudied lessons.");
    }

    const oldKey = "path:earlier";
    const oldDate = new Date("2020-09-29");

    await prisma.$transaction([
      prisma.plan.update({ data: { inputsKey: oldKey }, where: { id: plan.id } }),
      prisma.lesson.update({ data: { setAsideAt: oldDate }, where: { id: withdrawn.lessonId } }),
      prisma.planItem.delete({ where: { id: dropped.id } }),
    ]);

    await prisma.planChange.create({
      data: {
        kind: "edited",
        payload: { operations: [{ kind: "setTargetDate", targetDate: null }] },
        planId: plan.id,
        reason: "Study time",
        status: "proposed",
      },
    });

    mockSession(userId);

    const { result: projection, writes } = await countDatabaseStatements(() =>
      readPathItems(userId, goalId),
    );

    expect(writes).toBe(0);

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
    const skillId = library.skills[1]?.id;

    await createGoalPath({ goalId, graph: library.graph });
    await prisma.planItem.deleteMany({ where: { planId: plan.id, skillId } });

    const old = await prisma.planItem.create({
      data: {
        kind: "lesson",
        lessons: 10,
        planId: plan.id,
        position: 999,
        skillId,
        status: "testedOut",
        titleSnapshot: "",
      },
    });

    await prisma.plan.update({ data: { inputsKey: "path:earlier" }, where: { id: plan.id } });

    const readTopic = () =>
      prisma.planItem.findMany({
        orderBy: { position: "asc" },
        select: { facts: true, id: true, lessons: true },
        where: { planId: plan.id, skillId },
      });

    await refreshGoalPath({ goalId });

    const topic = await readTopic();

    expect(topic.map((item) => item.lessons)).toStrictEqual([4, 3, 3]);
    expect(topic[0]?.id).toBe(old.id);

    const [first] = library.lessons;

    await prisma.lesson.update({
      data: { setAsideAt: new Date("2020-09-29") },
      where: { id: first?.id },
    });

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "refreshed" });
    await expect(readTopic()).resolves.toStrictEqual(topic);
  });
});
