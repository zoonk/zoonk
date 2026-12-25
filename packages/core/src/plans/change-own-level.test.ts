import { randomUUID } from "node:crypto";
import { db, eq, foundRow, jsonAt, matching, tables } from "@zoonk/db";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import * as goalSkillGraph from "../learner/_utils/goal-skill-graph";
import { markPlansChanged } from "../learner/_utils/mark-learner-changed";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import * as planSnapshot from "./_utils/plan-snapshot";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPath } from "./create-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { parsePlanGraph } from "./path/plan-state";

/** A Monday in 2020, before other tests' learning events, so pace estimates don't move dates. */
const NOW = new Date("2020-09-28T12:00:00Z");
const TIME_ZONE = "UTC";

async function setup() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Next"],
    skills: [
      { lessons: 1, round: 0 },
      { lessons: 1, round: 0 },
      { lessons: 1, round: 1 },
      { lessons: 1, round: 1 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "intermediate" },
    settings: { startDate: "2020-09-28" },
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, library, plan, user };
}

function change(goalId: string, level: "advanced" | "basic" | "intermediate" | "none") {
  return changeOwnLevel({ goalId, input: { level, timeZone: TIME_ZONE } });
}

function markWhileReadingPlan(planId: string) {
  const load = goalSkillGraph.loadGoalPlan;

  return vi.spyOn(goalSkillGraph, "loadGoalPlan").mockImplementationOnce(async (...input) => {
    await db.transaction((tx) => markPlansChanged(tx, { planIds: [planId] }));
    return load(...input);
  });
}

async function graphSkillIds(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
  return parsePlanGraph(plan.graph).skills.map((skill) => skill.skillId);
}

describe(changeOwnLevel, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("lowering adds the missing foundations first, keeps tested-out work, and can be undone", async () => {
    const { goal, library, plan } = await setup();
    const [first] = library.skills;
    const foundation = await skillFixture({ name: `Counting ${randomUUID()}` });

    await skillPrerequisiteFixture({ prerequisiteId: foundation.id, skillId: first?.id ?? "" });

    const testedOut = foundRow(
      await db.query.planItems.findFirst({ where: { kind: "lesson", planId: plan.id } }),
    );

    await db
      .update(tables.planItems)
      .set({ completedAt: NOW, status: "testedOut" })
      .where(eq(tables.planItems.id, testedOut.id));

    const result = await change(goal.id, "basic");

    expect(result).toMatchObject({
      ownLevel: { direction: "lower", level: "basic", testOuts: [] },
      status: "ready",
    });

    const added = result.status === "ready" ? result.ownLevel.change : null;

    expect(added).toMatchObject({ canUndo: true, reason: null, source: "ownLevel" });

    expect(added?.operations).toStrictEqual([
      {
        kind: "addSkills",
        skills: [
          {
            area: null,
            beforeSkillId: first?.id,
            lessons: 1,
            name: foundation.name,
            skillId: foundation.id,
          },
        ],
      },
    ]);

    await expect(graphSkillIds(plan.id)).resolves.toStrictEqual([
      foundation.id,
      ...library.skills.map((skill) => skill.id),
    ]);

    const [storedGoal, keptItem] = await Promise.all([
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: testedOut.id } }).then(foundRow),
    ]);

    expect(storedGoal.details).toMatchObject({ level: "basic" });
    expect(keptItem.status).toBe("testedOut");

    const undone = await decidePathChange({
      changeId: added?.id ?? "",
      decision: { status: "undone" },
      goalId: goal.id,
    });

    expect(undone.status).toBe("updated");
    await expect(graphSkillIds(plan.id)).resolves.not.toContain(foundation.id);
  });

  it("lowering still adds the foundations when another write lands while they're planned", async () => {
    const { goal, library, plan } = await setup();
    const [first] = library.skills;
    const foundation = await skillFixture({ name: `Counting ${randomUUID()}` });

    await skillPrerequisiteFixture({ prerequisiteId: foundation.id, skillId: first?.id ?? "" });
    const marked = markWhileReadingPlan(plan.id);

    const result = await change(goal.id, "basic");

    expect(marked).toHaveBeenCalledWith(goal.id);

    expect(result).toMatchObject({
      ownLevel: {
        change: { canUndo: true, source: "ownLevel" },
        direction: "lower",
        level: "basic",
        testOuts: [],
      },
      status: "ready",
    });

    await expect(graphSkillIds(plan.id)).resolves.toStrictEqual([
      foundation.id,
      ...library.skills.map((skill) => skill.id),
    ]);
  });

  it("rolls back a lower level when its foundations fail to save and adds them once on retry", async () => {
    const { goal, library, plan, user } = await setup();
    const foundation = await skillFixture({ name: `Counting ${randomUUID()}` });

    await skillPrerequisiteFixture({
      prerequisiteId: foundation.id,
      skillId: library.skills[0]?.id ?? "",
    });

    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const owedBefore = await listOwed(user.id);

    // A request failure after the level write cannot safely be caused with the real database.
    vi.spyOn(planSnapshot, "savePlanSnapshot").mockImplementationOnce(async ({ tx }) => {
      await expect(
        tx.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      ).resolves.toMatchObject({ details: { level: "basic" } });

      throw new Error("request died after saving the level");
    });

    await expect(change(goal.id, "basic")).rejects.toThrow("request died after saving the level");

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: { level: "intermediate" } });

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toStrictEqual(before);

    await expect(listOwed(user.id)).resolves.toStrictEqual(owedBefore);

    await expect(change(goal.id, "basic")).resolves.toMatchObject({
      ownLevel: { change: { canUndo: true, source: "ownLevel" }, direction: "lower" },
      status: "ready",
    });

    await expect(change(goal.id, "basic")).resolves.toMatchObject({
      ownLevel: { change: null, direction: "same" },
      status: "ready",
    });

    await expect(graphSkillIds(plan.id)).resolves.toStrictEqual([
      foundation.id,
      ...library.skills.map((skill) => skill.id),
    ]);

    await expect(
      db.$count(
        tables.planChanges,
        matching.planChanges({
          RAW: (row) => jsonAt(row.payload, ["source"]).eq("ownLevel"),
          planId: plan.id,
        }),
      ),
    ).resolves.toBe(1);

    await expect(
      db.$count(tables.planItems, matching.planItems({ planId: plan.id, skillId: foundation.id })),
    ).resolves.toBe(1);
  });

  it("adds foundations once when the same lower level is requested concurrently", async () => {
    const { goal, library, plan } = await setup();
    const foundation = await skillFixture({ name: `Counting ${randomUUID()}` });

    await skillPrerequisiteFixture({
      prerequisiteId: foundation.id,
      skillId: library.skills[0]?.id ?? "",
    });

    const results = await Promise.all([change(goal.id, "basic"), change(goal.id, "basic")]);

    expect(results).toMatchObject([{ status: "ready" }, { status: "ready" }]);

    await change(goal.id, "basic");

    await expect(graphSkillIds(plan.id)).resolves.toStrictEqual([
      foundation.id,
      ...library.skills.map((skill) => skill.id),
    ]);

    await expect(
      db.$count(
        tables.planChanges,
        matching.planChanges({
          RAW: (row) => jsonAt(row.payload, ["source"]).eq("ownLevel"),
          planId: plan.id,
        }),
      ),
    ).resolves.toBe(1);

    await expect(
      db.$count(tables.planItems, matching.planItems({ planId: plan.id, skillId: foundation.id })),
    ).resolves.toBe(1);
  });

  it("raising still offers the test-outs when another write lands while they're read", async () => {
    const { goal, library, plan } = await setup();
    const marked = markWhileReadingPlan(plan.id);

    const result = await change(goal.id, "advanced");

    expect(marked).toHaveBeenCalledWith(goal.id);

    expect(result).toMatchObject({
      ownLevel: { change: null, direction: "higher", level: "advanced" },
      status: "ready",
    });

    expect(result.status === "ready" ? result.ownLevel.testOuts : []).toStrictEqual([
      { chapterId: library.chapters[0]?.id, title: library.chapters[0]?.title },
      { chapterId: library.chapters[1]?.id, title: library.chapters[1]?.title },
    ]);
  });

  it("raising offers test-outs for the chapters the new level covers and skips nothing", async () => {
    const { goal, library, plan } = await setup();
    const before = await db.query.planItems.findMany({ where: { planId: plan.id } });

    const result = await change(goal.id, "advanced");

    expect(result).toMatchObject({
      ownLevel: { change: null, direction: "higher", level: "advanced" },
      status: "ready",
    });

    expect(result.status === "ready" ? result.ownLevel.testOuts : []).toStrictEqual([
      { chapterId: library.chapters[0]?.id, title: library.chapters[0]?.title },
      { chapterId: library.chapters[1]?.id, title: library.chapters[1]?.title },
    ]);

    const after = await db.query.planItems.findMany({ where: { planId: plan.id } });

    expect(after.map((item) => item.status)).toStrictEqual(before.map((item) => item.status));
  });

  it("changes only the learner's own goals", async () => {
    const { goal } = await setup();

    const other = await userFixture();
    mockSession(other.id);

    await expect(change(goal.id, "basic")).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(change(goal.id, "basic")).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it("saves a changed level once and leaves its plan unchanged on replay", async () => {
    const { goal, plan } = await setup();
    const planBefore = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    await Promise.all([change(goal.id, "advanced"), change(goal.id, "advanced")]);

    const saved = foundRow(
      await db.query.plans.findFirst({
        columns: { inputVersion: true, inputsKey: true, version: true },
        where: { id: plan.id },
      }),
    );

    expect(saved.inputVersion).toBe(planBefore.inputVersion + 1);

    await change(goal.id, "advanced");

    await expect(
      db.query.plans
        .findFirst({
          columns: { inputVersion: true, inputsKey: true, version: true },
          where: { id: plan.id },
        })
        .then(foundRow),
    ).resolves.toStrictEqual(saved);
  });

  it("owes the lessons a new level prepares even when the plan's layout stays the same", async () => {
    const { goal, plan, user } = await setup();
    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    await change(goal.id, "advanced");

    await expect(
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
    ).resolves.toMatchObject({ lessonsAskedAt: NOW, version: before.version });

    await expect(listOwed(user.id)).resolves.toStrictEqual([
      {
        input: { goalId: goal.id, lessonsAskedAt: NOW.getTime() },
        key: goal.id,
        kind: "prepareGoalLessons",
      },
    ]);
  });
});
