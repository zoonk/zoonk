import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { seedPersonaCopy } from "../../seed/seed";
import { refreshGoalPath } from "../refresh-goal-path";
import { readPathItems } from "./path-items";

describe("a path projected from an existing dated plan", () => {
  it("projects work left aside or dropped for time without writing", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "existing-ordered-path",
      email: "existing-ordered-path@zoonk.test",
      persona: "stocks",
    });

    const plan = await prisma.plan.findUniqueOrThrow({
      include: {
        items: {
          orderBy: { position: "asc" },
          where: { kind: "lesson", lessonId: { not: null }, status: "todo" },
        },
      },
      where: { goalId },
    });

    const [setAside, dropped] = plan.items.slice(-2);

    if (!setAside?.lessonId || !dropped?.lessonId) {
      throw new Error("The dated seed plan needs two unstudied lessons.");
    }

    await prisma.planItem.update({ data: { status: "skipped" }, where: { id: setAside.id } });
    await prisma.planItem.delete({ where: { id: dropped.id } });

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

    expect(beforeSave.inputsKey).toBe(plan.inputsKey);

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

    expect(saved.items.map(({ scheduledFor }) => scheduledFor).every((date) => date === null)).toBe(
      true,
    );

    expect(saved.items.find(({ id }) => id === setAside.id)?.status).toBe("todo");
    expect(saved.items.some(({ lessonId }) => lessonId === dropped.lessonId)).toBe(true);

    await expect(refreshGoalPath({ goalId })).resolves.toStrictEqual({ status: "unchanged" });
  });
});
