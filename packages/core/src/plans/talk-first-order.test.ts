import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { refreshGoalPath } from "./refresh-goal-path";

async function setup(details: Record<string, unknown>) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    skills: Array.from({ length: 4 }, () => ({
      area: "Italiano",
      lessons: 2,
      level: "beginner" as const,
      size: 2,
    })),
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none", targetScore: "A2", ...details },
    kind: "language",
    settings: { startDate: "2020-09-28", stopsAtAim: true },
    targetLanguage: "it",
    userId: user.id,
  });

  mockSession(user.id);

  const skillIds = library.graph.skills.map((skill) => skill.skillId);
  return { goal, graph: library.graph, plan, skillIds };
}

function tagSpoken(skillId: string | undefined) {
  return db
    .update(tables.skills)
    .set({ mainMode: "spokenInteraction" })
    .where(eq(tables.skills.id, foundRow(skillId)))
    .returning()
    .then(foundRow);
}

async function readPlan(planId: string) {
  const [plan, items] = await Promise.all([
    db.query.plans
      .findFirst({ columns: { inputsKey: true }, where: { id: planId } })
      .then(foundRow),
    db.query.planItems.findMany({
      columns: { kind: true, lessonId: true, skillId: true },
      orderBy: { position: "asc" },
      where: { planId },
    }),
  ]);

  return { inputsKey: plan.inputsKey, items };
}

async function firstLessonSkill(planId: string) {
  const { items } = await readPlan(planId);
  return items.find((item) => item.kind === "lesson")?.skillId;
}

describe("a language plan's talk-first order", () => {
  it("opens with a situation learners talk through when the goal is about conversation", async () => {
    const { goal, graph, plan, skillIds } = await setup({ languageFocus: "conversation" });
    await tagSpoken(skillIds[2]);

    await createGoalPath({ goalId: goal.id, graph });

    await expect(firstLessonSkill(plan.id)).resolves.toBe(skillIds[2]);
  });

  it("keeps a balanced plan's inputs key and lessons when its situations get their modes", async () => {
    const { goal, graph, plan, skillIds } = await setup({});

    await createGoalPath({ goalId: goal.id, graph });
    const before = await readPlan(plan.id);

    await tagSpoken(skillIds[2]);
    await refreshGoalPath({ goalId: goal.id });

    await expect(readPlan(plan.id)).resolves.toStrictEqual(before);
    expect(before.items.find((item) => item.kind === "lesson")?.skillId).toBe(skillIds[0]);
  });
});
