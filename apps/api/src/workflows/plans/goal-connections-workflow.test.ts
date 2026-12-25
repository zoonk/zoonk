import { writeGoalConnections } from "@zoonk/ai/tasks/curriculum/goal-connections";
import { classifyGoalSpecificity } from "@zoonk/ai/tasks/identity/goal-specificity";
import { UnusableOutputError } from "@zoonk/ai/unusable-output";
import { listGoalsOwingConnections } from "@zoonk/core/plans/plan-goal-connections";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { goalConnectionsWorkflow } from "./goal-connections-workflow";

const GENERAL_GOAL = "Anemia in heart failure";
const LEARNER_WORDS = "SENTINEL my patient Ana";

async function owedPlan({ breadth = "bounded" }: { breadth?: "bounded" | "field" } = {}) {
  const user = await userFixture();

  const [ferritin, workup] = await Promise.all([
    skillFixture({ name: `Read ferritin ${crypto.randomUUID()}` }),
    skillFixture({ name: `Work up a case ${crypto.randomUUID()}` }),
  ]);

  const goal = await goalFixture({
    details: { breadth },
    prompt: `${LEARNER_WORDS} has anemia and heart failure ${crypto.randomUUID()}`,
    userId: user.id,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: { skills: plannedSkills([ferritin, workup]) },
  });

  return { ferritin, goal, plan, workup };
}

async function readPlan(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  const graph = plan.graph as { skills: { goalConnection?: string }[] };

  return {
    checkedAt: plan.connectionsCheckedAt,
    connections: graph.skills.map((skill) => skill.goalConnection),
  };
}

describe(goalConnectionsWorkflow, () => {
  beforeEach(() => {
    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ generalGoal: GENERAL_GOAL, personalDetails: [], privateCourse: false }),
    );

    vi.mocked(writeGoalConnections).mockResolvedValue(
      taskResult({
        s1: "Ferritin tells iron deficiency apart when inflammation raises it.",
        s2: "The workup brings the findings together.",
      }),
    );
  });

  it("writes a shared narrow goal's sentences from its general form, never the learner's words", async () => {
    const { goal, plan } = await owedPlan();

    await expect(goalConnectionsWorkflow({ goalId: goal.id })).resolves.toBe(2);

    expect(writeGoalConnections).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ goal: GENERAL_GOAL, language: "en" }),
    );

    expect(JSON.stringify(vi.mocked(writeGoalConnections).mock.calls)).not.toContain("SENTINEL");

    await expect(readPlan(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [
        "Ferritin tells iron deficiency apart when inflammation raises it.",
        "The workup brings the findings together.",
      ],
    });
  });

  it("takes the general form the build decided, without deciding it again", async () => {
    const { goal } = await owedPlan();

    await goalConnectionsWorkflow({ generalGoal: "Iron in heart failure", goalId: goal.id });

    expect(classifyGoalSpecificity).not.toHaveBeenCalled();

    expect(writeGoalConnections).toHaveBeenCalledWith(
      expect.objectContaining({ goal: "Iron in heart failure" }),
    );
  });

  it("marks a private or broad goal's plan with no sentences and sends nothing", async () => {
    const field = await owedPlan({ breadth: "field" });
    const own = await owedPlan();

    vi.mocked(classifyGoalSpecificity).mockResolvedValue(
      taskResult({ generalGoal: null, personalDetails: [LEARNER_WORDS], privateCourse: true }),
    );

    await expect(goalConnectionsWorkflow({ goalId: field.goal.id })).resolves.toBe(0);
    await expect(goalConnectionsWorkflow({ goalId: own.goal.id })).resolves.toBe(0);

    expect(writeGoalConnections).not.toHaveBeenCalled();

    await expect(
      Promise.all([readPlan(field.plan.id), readPlan(own.plan.id)]),
    ).resolves.toStrictEqual(
      [field, own].map(() => ({
        checkedAt: expect.any(Date),
        connections: [undefined, undefined],
      })),
    );
  });

  it("marks the plan when the writer never gives usable sentences, so no sweep pays for it again", async () => {
    const { goal, plan } = await owedPlan();

    vi.mocked(writeGoalConnections).mockRejectedValue(
      new UnusableOutputError("The model refused the input"),
    );

    await expect(goalConnectionsWorkflow({ goalId: goal.id })).rejects.toThrow("refused");

    await expect(readPlan(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [undefined, undefined],
    });

    await expect(listGoalsOwingConnections()).resolves.not.toContain(goal.id);
  });

  it("leaves the plan to the next sweep when an outage outlasts the writer's retries", async () => {
    const { goal, plan } = await owedPlan();
    vi.mocked(writeGoalConnections).mockRejectedValueOnce(new Error("The provider is down"));

    await expect(goalConnectionsWorkflow({ goalId: goal.id })).rejects.toThrow("down");
    await expect(listGoalsOwingConnections()).resolves.toContain(goal.id);

    await expect(goalConnectionsWorkflow({ goalId: goal.id })).resolves.toBe(2);
    await expect(readPlan(plan.id)).resolves.toMatchObject({ checkedAt: expect.any(Date) });
  });

  it("does nothing for a plan already marked", async () => {
    const { goal, plan } = await owedPlan();

    await db
      .update(tables.plans)
      .set({ connectionsCheckedAt: new Date() })
      .where(eq(tables.plans.id, plan.id));

    await expect(goalConnectionsWorkflow({ goalId: goal.id })).resolves.toBe(0);
    expect(writeGoalConnections).not.toHaveBeenCalled();
  });
});
