import { writeGoalConnections } from "@zoonk/ai/tasks/curriculum/goal-connections";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { loadPlanContext } from "./_utils/plan-context";
import { savePlanSnapshot } from "./_utils/plan-snapshot";
import { createGoalPath } from "./create-goal-plan";
import { parsePlanGraph } from "./path/plan-state";
import { undoPathChange } from "./path/undo-path-change";
import {
  listGoalsOwingConnections,
  loadConnectionRequest,
  savePlanConnections,
  writePlanConnections,
} from "./plan-goal-connections";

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
    details: { breadth },
    settings: { startDate: "2020-09-28" },
    timezone: "UTC",
    userId: user.id,
    ...attrs,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  return { goal, library, plan, user };
}

async function readConnections(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));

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

    await db
      .update(tables.users)
      .set({ isAnonymous: true })
      .where(eq(tables.users.id, guest.user.id));

    await db
      .update(tables.plans)
      .set({ connectionsCheckedAt: NOW })
      .where(eq(tables.plans.id, checked.plan.id));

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

    await db
      .update(tables.skills)
      .set({ description: "SENTINEL learner words", visibility: "private" })
      .where(eq(tables.skills.id, foundRow(own).id));

    const loaded = await request(goal.id);

    expect(JSON.stringify(loaded.skills)).not.toContain("SENTINEL");
    expect(Object.values(loaded.idsByKey)).not.toContain(own?.id);
  });

  it("asks no model when every shared skill already has its sentence", async () => {
    const { goal, library, plan } = await plannedGoal();

    await savePlanConnections({
      connections: Object.fromEntries(library.skills.map((skill) => [skill.id, "A sentence."])),
      request: await request(goal.id),
    });

    await db
      .update(tables.plans)
      .set({ connectionsCheckedAt: null })
      .where(eq(tables.plans.id, plan.id));

    await expect(request(goal.id)).resolves.toMatchObject({ idsByKey: {}, skills: [] });
  });

  it("is null once the plan is marked", async () => {
    const { goal, plan } = await plannedGoal();

    await db
      .update(tables.plans)
      .set({ connectionsCheckedAt: NOW })
      .where(eq(tables.plans.id, plan.id));

    await expect(loadConnectionRequest(goal.id)).resolves.toBeNull();
  });
});

describe(writePlanConnections, () => {
  it("maps the writer's keys back to skill ids", async () => {
    const { goal, library } = await plannedGoal();
    const loaded = await request(goal.id);

    vi.mocked(writeGoalConnections).mockResolvedValueOnce({
      data: {
        s1: "First tells the cases apart.",
        s2: "Second settles the middle step.",
        s3: "Third answers it whole.",
      },
    } as never);

    const written = await writePlanConnections({
      analytics: { contentScope: "personal" },
      goal: "Choosing running shoes for flat feet",
      language: "en",
      request: loaded,
    });

    expect(written).toStrictEqual({
      [library.skills[0]?.id ?? ""]: "First tells the cases apart.",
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
    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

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

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ inputsKey: before.inputsKey, version: before.version });

    await expect(listGoalsOwingConnections()).resolves.not.toContain(goal.id);
  });

  it("marks a plan with no sentences too, so the sweep stops owing it", async () => {
    const { goal, plan } = await plannedGoal();

    await savePlanConnections({ connections: {}, request: await request(goal.id) });

    await expect(readConnections(plan.id)).resolves.toMatchObject({ checkedAt: expect.any(Date) });
  });

  it("keeps a sentence the plan already has, and saves nothing after another run saved", async () => {
    const { goal, library, plan } = await plannedGoal();
    const [first, second] = library.skills.map((skill) => skill.id);
    const loaded = await request(goal.id);

    await savePlanConnections({
      connections: { [first ?? ""]: "First tells the cases apart." },
      request: loaded,
    });

    await db
      .update(tables.plans)
      .set({ connectionsCheckedAt: null })
      .where(eq(tables.plans.id, plan.id));

    await savePlanConnections({
      connections: {
        [first ?? ""]: "A rewrite.",
        [second ?? ""]: "Second settles the middle step.",
      },
      request: loaded,
    });

    await expect(
      savePlanConnections({ connections: { [first ?? ""]: "Late." }, request: loaded }),
    ).resolves.toBe(false);

    await expect(readConnections(plan.id)).resolves.toMatchObject({
      connections: ["First tells the cases apart.", "Second settles the middle step.", undefined],
    });
  });

  it("leaves the plan owed when a skill joined the graph after the run read it", async () => {
    const { goal, plan } = await plannedGoal();
    const loaded = await request(goal.id);

    await savePlanConnections({
      connections: {},
      request: { ...loaded, skillIds: loaded.skillIds.slice(1) },
    });

    await expect(readConnections(plan.id)).resolves.toMatchObject({ checkedAt: null });
    await expect(listGoalsOwingConnections()).resolves.toContain(goal.id);
  });
});

describe(undoPathChange, () => {
  it("keeps the sentences saved after the snapshot an undo restores", async () => {
    const { goal, library, plan } = await plannedGoal();
    const sentence = "First tells the cases apart.";

    const loadContext = async () => {
      const context = await loadPlanContext({ goal, timeZone: "UTC" });

      if (!context) {
        throw new Error("Expected the plan's context");
      }

      return context;
    };

    const before = await loadContext();

    const change = foundRow(
      await db
        .insert(tables.planChanges)
        .values({
          kind: "edited",
          payload: {},
          planId: plan.id,
          reason: "Test change",
          status: "applied",
        })
        .returning(),
    );

    await db.transaction((tx) => savePlanSnapshot({ changeId: change.id, context: before, tx }));

    await savePlanConnections({
      connections: { [library.skills[0]?.id ?? ""]: sentence },
      request: await request(goal.id),
    });

    await expect(undoPathChange({ change, context: await loadContext() })).resolves.toBe(true);

    await expect(readConnections(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [sentence, undefined, undefined],
    });
  });
});

describe(createGoalPath, () => {
  it("keeps the sentences through a build of the same skills, and owes one for a skill a build adds", async () => {
    const { goal, library, plan } = await plannedGoal();
    const sentence = "First tells the cases apart.";

    await savePlanConnections({
      connections: { [library.skills[0]?.id ?? ""]: sentence },
      request: await request(goal.id),
    });

    const again = { ...library.graph };

    await createGoalPath({ goalId: goal.id, graph: again });

    await expect(readConnections(plan.id)).resolves.toStrictEqual({
      checkedAt: expect.any(Date),
      connections: [sentence, undefined, undefined],
    });

    const added = await planLibraryFixture({ skills: [{ lessons: 2 }] });
    const wider = { ...library.graph, skills: [...library.graph.skills, ...added.graph.skills] };

    await createGoalPath({ goalId: goal.id, graph: wider });

    await expect(readConnections(plan.id)).resolves.toStrictEqual({
      checkedAt: null,
      connections: [sentence, undefined, undefined, undefined],
    });
  });
});
