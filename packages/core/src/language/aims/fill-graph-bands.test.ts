import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../../plans/_test-utils/plan-library";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { createGoalPath } from "../../plans/create-goal-plan";
import { refreshGoalPath } from "../../plans/refresh-goal-path";
import { fillLanguageGraphBands } from "./fill-graph-bands";

/** A plan made before every language graph had to reach C1: it holds no advanced situation. */
async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Everyday", "Fluent"],
    skills: [
      { area: "Italiano", lessons: 2, level: "beginner", round: 0 },
      { area: "Italiano", lessons: 2, level: "intermediate", round: 1 },
      { area: "Italiano", lessons: 2, level: "advanced", round: 2 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none", targetScore: "B1" },
    kind: "language",
    settings: { startDate: "2020-09-28", stopsAtAim: true },
    targetLanguage: "it",
    userId: user.id,
  });

  const [basics, everyday, fluent] = library.graph.skills;

  if (!basics || !everyday || !fluent) {
    throw new Error("The library needs a skill in each band.");
  }

  await createGoalPath({ goalId: goal.id, graph: { skills: [basics, everyday] } });
  mockSession(user.id);

  await prisma.planItem.updateMany({
    data: { completedAt: new Date(), status: "done" },
    where: { kind: "lesson", planId: plan.id, skillId: basics.skillId },
  });

  return { advanced: fluent.skillId, goal, plan, source: library.graph };
}

async function listLessons(planId: string) {
  const items = await prisma.planItem.findMany({
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
  });

  return items.map((item) => ({ skillId: item.skillId, status: item.status }));
}

async function raiseAim(goalId: string) {
  await changeGoalPath({ goalId, input: { operations: [{ aim: "C1", kind: "setAim" }] } });
}

describe(fillLanguageGraphBands, () => {
  it("plans the lessons up to C1 once a learner raises the aim, keeping what they finished", async () => {
    const { advanced, goal, plan, source } = await setup();
    const before = await listLessons(plan.id);

    await expect(fillLanguageGraphBands({ goalId: goal.id, source })).resolves.toBe("filled");

    // The aim is still B1, so the plan the learner sees doesn't change yet.
    await expect(listLessons(plan.id)).resolves.toStrictEqual(before);

    await raiseAim(goal.id);

    const lessons = await listLessons(plan.id);

    expect(lessons).toContainEqual({ skillId: advanced, status: "todo" });
    expect(lessons.filter((lesson) => lesson.status === "done")).toHaveLength(2);

    await expect(fillLanguageGraphBands({ goalId: goal.id, source })).resolves.toBe("unchanged");
  });

  it("says so when the graph it was given has no situation in the band the plan lacks", async () => {
    const { advanced, goal, source } = await setup();

    // The Library matched the graph's advanced situation to a skill of a lower band.
    await prisma.skill.update({ data: { level: "intermediate" }, where: { id: advanced } });

    await expect(fillLanguageGraphBands({ goalId: goal.id, source })).resolves.toBe("lacking");
  });

  it("gives a paused plan its bands for when the learner resumes it", async () => {
    const { advanced, goal, plan, source } = await setup();

    await prisma.goal.update({ data: { status: "paused" }, where: { id: goal.id } });

    await expect(fillLanguageGraphBands({ goalId: goal.id, source })).resolves.toBe("filled");

    await prisma.goal.update({
      data: { details: { level: "none", targetScore: "C1" }, status: "active" },
      where: { id: goal.id },
    });

    await refreshGoalPath({ goalId: goal.id });

    await expect(listLessons(plan.id)).resolves.toContainEqual({
      skillId: advanced,
      status: "todo",
    });
  });
});
