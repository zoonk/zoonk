import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalPlan } from "../learner/_utils/goal-skill-graph";
import { markPlanItemsTestedOut } from "../learner/_utils/known-skills";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { loadPlanAtToken } from "./_utils/plan-token";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { commitPath } from "./path/commit-path";
import { computePath } from "./path/compute-path";
import { applyPlanOperations } from "./path/plan-operations";
import { type PlanGraph } from "./path/plan-state";
import { refreshGoalPath } from "./refresh-goal-path";

const PLACED_AT = new Date("2020-09-28T12:05:00Z");

function toStructure(writtenSections: string[]) {
  return blueprintStructure({
    formats: [
      {
        citation: { passage: "", sourceId: "notice" },
        description: "Discursive answer",
        kind: "essay",
        options: null,
        sections: writtenSections,
      },
    ],
  });
}

/** `unmarked` is the plan's graph as it reads with no topic of the written test marked as one. */
async function setup() {
  const user = await userFixture();
  const blueprint = await examBlueprintFixture({ structure: toStructure(["Discursiva"]) });

  const { graph: unmarked } = await planLibraryFixture({
    rounds: ["Preparação"],
    skills: [
      { area: "Português", lessons: 6 },
      { area: "Discursiva", lessons: 6 },
      { area: "Direito", lessons: 12 },
    ],
  });

  const graph: PlanGraph = {
    ...unmarked,
    skills: unmarked.skills.map((skill) => ({ ...skill, outcome: skill.area === "Discursiva" })),
  };

  const { goal, plan } = await unplannedGoalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date("2020-11-08T00:00:00Z"),
    userId: user.id,
  });

  mockSession(user.id);

  const lessonsOn = (area: string) =>
    db.query.planItems.findMany({
      columns: { completedAt: true, id: true, status: true },
      orderBy: { position: "asc" },
      where: {
        kind: "lesson",
        planId: plan.id,
        skillId: foundRow(unmarked.skills.find((skill) => skill.area === area)).skillId,
      },
    });

  return { blueprint, goal, graph, lessonsOn, plan, unmarked };
}

describe("the topics an exam asks for in writing", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2020-09-28T12:00:00Z"));
  });

  it("have no lessons in the plan, besides one the learner finished while it had them", async () => {
    const { goal, graph, lessonsOn, unmarked } = await setup();

    await createGoalPath({ goalId: goal.id, graph: unmarked });
    const [finished] = await lessonsOn("Discursiva");

    await db
      .update(tables.planItems)
      .set({ completedAt: PLACED_AT, status: "done" })
      .where(eq(tables.planItems.id, finished?.id ?? ""));

    await createGoalPath({ goalId: goal.id, graph });

    await expect(lessonsOn("Discursiva")).resolves.toStrictEqual([
      { completedAt: PLACED_AT, id: finished?.id, status: "done" },
    ]);

    await expect(lessonsOn("Português")).resolves.toHaveLength(6);
  });

  it("leave their subject out of the ones to focus on, since no lesson of it can come first", async () => {
    const { goal, graph } = await setup();

    await createGoalPath({ goalId: goal.id, graph });

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { areas: [{ name: "Português" }, { name: "Direito" }] },
    });
  });

  it("have lessons once the learner asks for them", async () => {
    const { goal, graph, lessonsOn } = await setup();
    const topic = foundRow(graph.skills.find((skill) => skill.outcome));

    await createGoalPath({ goalId: goal.id, graph });
    const context = foundRow(await loadPlanAtToken(goal.id));

    const asked = applyPlanOperations({
      goalKind: "exam",
      operations: [
        {
          kind: "addSkills",
          skills: [
            {
              area: null,
              beforeSkillId: null,
              lessons: 6,
              name: topic.name,
              skillId: topic.skillId,
            },
          ],
        },
      ],
      state: context.state,
      today: context.today,
    });

    if ("error" in asked) {
      throw new Error(asked.error);
    }

    await commitPath({ computed: await computePath({ context, state: asked.state }), context });

    await expect(lessonsOn("Discursiva")).resolves.toHaveLength(6);
  });

  it("have lessons, and answers all along, only while the learner studies nothing else", async () => {
    const { goal, graph, lessonsOn } = await setup();
    const others = { areas: ["Português", "Direito"] };

    await createGoalPath({ goalId: goal.id, graph });

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ ...others, kind: "skipAreas" }] },
    });

    await expect(lessonsOn("Discursiva")).resolves.toHaveLength(6);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { writtenPractice: { cadence: "weekly" } },
    });

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ ...others, kind: "restoreAreas" }] },
    });

    await expect(lessonsOn("Discursiva")).resolves.toHaveLength(0);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { writtenPractice: { cadence: "finalWeeks" } },
    });
  });

  it("bring back lessons a notice change moved into them, after every lesson was finished", async () => {
    const { blueprint, goal, graph, lessonsOn, plan } = await setup();

    await createGoalPath({ goalId: goal.id, graph });

    const { items, skills } = await loadGoalPlan(goal.id);

    // Known by answers to multiple-choice questions, which don't show what the learner can write.
    await markPlanItemsTestedOut({
      goalId: goal.id,
      items,
      knownSkillIds: new Set(
        graph.skills.flatMap(({ area, skillId }) => (area === "Português" ? [skillId] : [])),
      ),
      placedSkills: skills,
      testedOutAt: PLACED_AT,
      timeZone: "UTC",
    });

    await db
      .update(tables.planItems)
      .set({ completedAt: PLACED_AT, status: "done" })
      .where(matching.planItems({ kind: "lesson", planId: plan.id, status: "todo" }));

    await db
      .update(tables.examBlueprints)
      .set({ structure: toStructure(["Discursiva", "Português"]) })
      .where(eq(tables.examBlueprints.id, blueprint.id));

    vi.setSystemTime(new Date("2020-09-30T12:00:00Z"));
    await refreshGoalPath({ goalId: goal.id });

    const after = await lessonsOn("Português");

    expect(after.length).toBeGreaterThan(0);
    expect(after.every((item) => item.status === "todo" && !item.completedAt)).toBe(true);
  });
});
