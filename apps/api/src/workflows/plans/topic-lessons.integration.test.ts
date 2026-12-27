import { waitForSleep } from "@workflow/vitest";
import { orderSkillLessons } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { createGoalPath } from "@zoonk/core/plans/create-goal-plan";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import {
  planLibraryFixture,
  unplannedGoalFixture,
} from "../../../../../packages/core/src/plans/_test-utils/plan-library";
import { wakeUntilEnded } from "../_test-utils/wake-until-ended";
import { followUpsWorkflow } from "../follow-ups/follow-ups-workflow";

vi.mock("@zoonk/ai/tasks/curriculum/skill-lesson-order", () => ({ orderSkillLessons: vi.fn() }));

/** A plan saved when it took its topic's whole unit, with room for two of its lessons, to lay out again. */
async function planToLayOut(graph: Parameters<typeof createGoalPath>[0]["graph"], userId: string) {
  const { goal, plan } = await unplannedGoalFixture({ kind: "learn", userId });
  await createGoalPath({ goalId: goal.id, graph });

  const skills = graph.skills.map((skill) => ({ ...skill, lessons: 2 }));
  await db.update(tables.plans).set({ graph: { skills } }).where(eq(tables.plans.id, plan.id));

  await db
    .insert(tables.followUps)
    .values({ input: { goalId: goal.id }, key: goal.id, kind: "refreshPath", userId });

  return plan.id;
}

describe("plans that share an overfull topic", () => {
  it("gives each the lessons it needs most when they're laid out at once, asking the model once", async () => {
    const [first, second, library] = await Promise.all([
      userFixture(),
      userFixture(),
      planLibraryFixture({ skills: [{ lessons: 8, size: 8 }] }),
    ]);

    const planIds = [
      await planToLayOut(library.graph, first.id),
      await planToLayOut(library.graph, first.id),
      await planToLayOut(library.graph, second.id),
    ];

    const ids = library.lessons.map((lesson) => lesson.id);
    const asked = Promise.withResolvers<null>();
    const answered = Promise.withResolvers<null>();

    vi.mocked(orderSkillLessons).mockImplementation(async () => {
      asked.resolve(null);
      await answered.promise;
      return taskResult(ids.toReversed());
    });

    const ordering = await start(followUpsWorkflow, [{ userId: first.id }]);
    await asked.promise;

    const waiting = await start(followUpsWorkflow, [{ userId: second.id }]);
    await Promise.race([waitForSleep(waiting), waiting.returnValue]);
    answered.resolve(null);

    await Promise.all([wakeUntilEnded(ordering), wakeUntilEnded(waiting)]);

    const items = await db.query.planItems.findMany({
      columns: { lessonId: true, planId: true },
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: { in: planIds } },
    });

    const kept = Map.groupBy(items, (item) => item.planId);

    expect(planIds.map((id) => kept.get(id)?.map((item) => item.lessonId))).toStrictEqual(
      planIds.map(() => ids.slice(-2)),
    );

    expect(orderSkillLessons).toHaveBeenCalledOnce();
  });
});
