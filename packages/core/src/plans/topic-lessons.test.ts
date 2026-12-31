import { orderSkillLessons } from "@zoonk/ai/tasks/curriculum/skill-lesson-order";
import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { listSkillsToOrder, saveSkillLessonOrder } from "../library/curriculum/skill-lesson-order";
import { pick } from "../stops/_test-utils/path-goal";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

vi.mock("@zoonk/ai/tasks/curriculum/skill-lesson-order", () => ({ orderSkillLessons: vi.fn() }));

/** A learner's plan with room for three lessons of a topic, saved when it took its course's whole unit. */
async function unitPlan() {
  const [user, library] = await Promise.all([
    userFixture(),
    planLibraryFixture({ skills: [{ lessons: 9, size: 9 }] }),
  ]);

  const { goal, plan } = await unplannedGoalFixture({ kind: "learn", userId: user.id });
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const skills = library.graph.skills.map((skill) => ({ ...skill, lessons: 3 }));
  await db.update(tables.plans).set({ graph: { skills } }).where(eq(tables.plans.id, plan.id));

  return { ...library, goal, plan };
}

async function savedLessons(planId: string) {
  const items = await db.query.planItems.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
  });

  return items.map((item) => item.lessonId);
}

describe("a topic whose course holds more lessons than its plan asks for", () => {
  it("cuts a plan to the lessons the topic needs most, keeping the one already finished", async () => {
    const { goal, lessons, plan, skills } = await unitPlan();
    const ids = lessons.map((lesson) => lesson.id);
    const skillId = pick(skills, 0).id;

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.lessonId, pick(ids, 0)));

    await expect(listSkillsToOrder({ goalIds: [goal.id] })).resolves.toStrictEqual([skillId]);

    vi.mocked(orderSkillLessons).mockResolvedValue({
      data: [pick(ids, 7), pick(ids, 4), ...ids.filter((_, index) => index !== 7 && index !== 4)],
    } as never);

    await saveSkillLessonOrder({ skillId, workflowRunId: "order" });

    await expect(listSkillsToOrder({ goalIds: [goal.id] })).resolves.toStrictEqual([]);

    await refreshGoalPath({ goalId: goal.id });

    await expect(savedLessons(plan.id)).resolves.toStrictEqual([
      pick(ids, 0),
      pick(ids, 4),
      pick(ids, 7),
    ]);
  });

  it("asks the model once for a set of lessons, however many runs want it or fail at it", async () => {
    const { skills } = await unitPlan();
    const skillId = pick(skills, 0).id;

    vi.mocked(orderSkillLessons).mockReset().mockRejectedValue(new Error("The model refused"));

    await expect(saveSkillLessonOrder({ skillId, workflowRunId: "first" })).rejects.toThrow(
      "The model refused",
    );

    await saveSkillLessonOrder({ skillId, workflowRunId: "second" });

    expect(orderSkillLessons).toHaveBeenCalledOnce();
  });

  it("leaves a private topic in its course's order, so no provider reads its lessons for this", async () => {
    const { goal, skills } = await unitPlan();

    await db
      .update(tables.skills)
      .set({ ownerId: goal.userId, visibility: "private" })
      .where(eq(tables.skills.id, pick(skills, 0).id));

    await expect(listSkillsToOrder({ goalIds: [goal.id] })).resolves.toStrictEqual([]);
  });
});

describe("an exam's next topics", () => {
  it("get their lessons ordered, so each opens with the ones it needs most", async () => {
    const [user, library] = await Promise.all([
      userFixture(),
      planLibraryFixture({ skills: Array.from({ length: 10 }, () => ({ lessons: 4 })) }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({ kind: "exam", userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const listTopics = async () => {
      const items = await db.query.planItems.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id },
      });

      return [...Map.groupBy(items, (item) => item.skillId ?? "")];
    };

    const topics = await listTopics();
    const next = topics.slice(0, 8).map(([skillId]) => skillId);

    await expect(listSkillsToOrder({ goalIds: [goal.id] })).resolves.toStrictEqual(next.toSorted());

    // The first topic already opens with the learner's lesson 1.
    const [skillId, own] = pick(topics, 1);
    const ids = own.flatMap((item) => item.lessonId ?? []);
    const needed = [pick(ids, 3), pick(ids, 1), pick(ids, 0), pick(ids, 2)];

    vi.mocked(orderSkillLessons).mockResolvedValue({ data: needed } as never);
    await saveSkillLessonOrder({ skillId, workflowRunId: "order" });
    await refreshGoalPath({ goalId: goal.id });

    const [, ordered] = pick(await listTopics(), 1);

    expect(ordered.map((item) => item.lessonId)).toStrictEqual(needed);
  });
});
