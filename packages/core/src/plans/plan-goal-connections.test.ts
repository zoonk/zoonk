import { writeGoalConnections } from "@zoonk/ai/tasks/curriculum/goal-connections";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPlan } from "./create-goal-plan";
import {
  listGoalsOwingConnections,
  loadConnectionRequest,
  savePlanConnections,
  writePlanConnections,
} from "./plan-goal-connections";
import { parsePlanGraph } from "./planner/plan-state";

const NOW = new Date("2020-09-28T12:00:00Z");

async function plannedGoal({
  breadth = "bounded",
  ...attrs
}: Pick<Parameters<typeof unplannedGoalFixture>[0], "kind" | "status"> & {
  breadth?: "bounded" | "field";
} = {}) {
  const user = await userFixture();

  // The second skill builds on the first, and the third on the second.
  const library = await planLibraryFixture({
    skills: [{ lessons: 2 }, { builds: 0, lessons: 2 }, { builds: 1, lessons: 2 }],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 12,
    details: { breadth },
    settings: { startDate: "2020-09-28" },
    timezone: "UTC",
    userId: user.id,
    ...attrs,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });

  return { goal, library, plan, user };
}

async function readConnections(planId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });

  return {
    checkedAt: plan.connectionsCheckedAt,
    connections: parsePlanGraph(plan.graph).skills.map((skill) => skill.goalConnection),
  };
}

async function request(goalId: string) {
  const loaded = await loadConnectionRequest(goalId);

  if (!loaded) {
    throw new Error("Expected the goal to owe its sentences");
  }

  return loaded;
}

describe(listGoalsOwingConnections, () => {
  it("lists active narrow learn goals with a graph whose sentences are owed, guests included", async () => {
    const owed = await plannedGoal();
    const guest = await plannedGoal();
    const checked = await plannedGoal();
    const field = await plannedGoal({ breadth: "field" });
    const exam = await plannedGoal({ kind: "exam" });
    const paused = await plannedGoal({ status: "paused" });
    const learner = await userFixture();

    const empty = await unplannedGoalFixture({
      details: { breadth: "bounded" },
      userId: learner.id,
    });

    await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.user.id } });

    await prisma.plan.update({
      data: { connectionsCheckedAt: NOW },
      where: { id: checked.plan.id },
    });

    const listed = await listGoalsOwingConnections();

    expect(listed).toContain(owed.goal.id);
    expect(listed).toContain(guest.goal.id);

    for (const left of [checked, field, exam, paused, empty]) {
      expect(listed).not.toContain(left.goal.id);
    }
  });
});

describe(loadConnectionRequest, () => {
  it("sends the Library's names in teaching order, with the later skills that build on each", async () => {
    const { goal, library } = await plannedGoal();

    const loaded = await request(goal.id);

    expect(loaded.skills).toStrictEqual(
      library.skills.map((skill, index) => ({
        description: skill.description,
        key: `s${index + 1}`,
        name: skill.name,
        neededBy: index < 2 ? [`s${index + 2}`] : [],
        outcome: false,
      })),
    );

    expect(loaded.idsByKey).toStrictEqual({
      s1: library.skills[0]?.id,
      s2: library.skills[1]?.id,
      s3: library.skills[2]?.id,
    });
  });

  it("never sends a private skill, whose words may be the learner's", async () => {
    const { goal, library } = await plannedGoal();
    const [, own] = library.skills;

    await prisma.skill.update({
      data: { description: "SENTINEL learner words", visibility: "private" },
      where: { id: own?.id },
    });

    const loaded = await request(goal.id);

    expect(JSON.stringify(loaded.skills)).not.toContain("SENTINEL");
    expect(Object.values(loaded.idsByKey)).not.toContain(own?.id);
  });

  it("is null once the plan is marked", async () => {
    const { goal, plan } = await plannedGoal();

    await prisma.plan.update({ data: { connectionsCheckedAt: NOW }, where: { id: plan.id } });

    await expect(loadConnectionRequest(goal.id)).resolves.toBeNull();
  });
});

describe(writePlanConnections, () => {
  it("maps the writer's keys back to skill ids and drops what it left empty", async () => {
    const { goal, library } = await plannedGoal();
    const loaded = await request(goal.id);

    vi.mocked(writeGoalConnections).mockResolvedValueOnce({
      data: { s1: null, s2: "Second settles the middle step.", s3: "Third answers it whole." },
    } as never);

    const written = await writePlanConnections({
      analytics: { contentScope: "personal" },
      goal: "Choosing running shoes for flat feet",
      language: "en",
      request: loaded,
    });

    expect(written).toStrictEqual({
      [library.skills[1]?.id ?? ""]: "Second settles the middle step.",
      [library.skills[2]?.id ?? ""]: "Third answers it whole.",
    });

    expect(vi.mocked(writeGoalConnections)).toHaveBeenCalledWith(
      expect.objectContaining({
        goal: "Choosing running shoes for flat feet",
        skills: loaded.skills,
      }),
    );
  });
});

describe(savePlanConnections, () => {
  it("saves each sentence on its skill and marks the plan, leaving its version alone", async () => {
    const { goal, library, plan } = await plannedGoal();
    const loaded = await request(goal.id);
    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    await expect(
      savePlanConnections({
        connections: { [library.skills[1]?.id ?? ""]: "Second settles the middle step." },
        request: loaded,
      }),
    ).resolves.toBe(true);

    await expect(readConnections(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [undefined, "Second settles the middle step.", undefined],
    });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputsKey: before.inputsKey,
      version: before.version,
    });

    await expect(listGoalsOwingConnections()).resolves.not.toContain(goal.id);
  });

  it("marks a plan with no sentences too, so the sweep stops owing it", async () => {
    const { goal, plan } = await plannedGoal();

    await savePlanConnections({ connections: {}, request: await request(goal.id) });

    await expect(readConnections(plan.id)).resolves.toMatchObject({ checkedAt: expect.any(Date) });
  });

  it("saves nothing written for a graph a rebuild replaced, or after another run saved", async () => {
    const { goal, library, plan } = await plannedGoal();
    const stale = await request(goal.id);
    const sentence = { [library.skills[0]?.id ?? ""]: "First tells the cases apart." };

    await prisma.plan.update({ data: { runId: "a-newer-build" }, where: { id: plan.id } });

    await expect(savePlanConnections({ connections: sentence, request: stale })).resolves.toBe(
      false,
    );

    const fresh = await request(goal.id);
    await savePlanConnections({ connections: {}, request: fresh });

    await expect(savePlanConnections({ connections: sentence, request: fresh })).resolves.toBe(
      false,
    );

    await expect(readConnections(plan.id)).resolves.toMatchObject({
      connections: [undefined, undefined, undefined],
    });
  });
});

describe(createGoalPlan, () => {
  it("owes the sentences again when a build saves a new graph, and keeps them when it rebuilds the saved one", async () => {
    const { goal, library, plan } = await plannedGoal();
    const sentence = "First tells the cases apart.";

    await savePlanConnections({
      connections: { [library.skills[0]?.id ?? ""]: sentence },
      request: await request(goal.id),
    });

    const stored = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const saved = parsePlanGraph(stored.graph);

    const rebuilt = { ...saved, phases: [...saved.phases, { milestone: null, name: "Deeper" }] };
    await createGoalPlan({ goalId: goal.id, graph: rebuilt });

    await expect(readConnections(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [sentence, undefined, undefined],
    });

    const fresh = {
      ...library.graph,
      phases: [...library.graph.phases, { milestone: null, name: "Again" }],
    };

    await createGoalPlan({ goalId: goal.id, graph: fresh });

    await expect(readConnections(plan.id)).resolves.toMatchObject({ checkedAt: null });
  });
});
