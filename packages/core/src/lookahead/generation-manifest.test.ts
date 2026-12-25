import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { unplannedCheckpointFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { markLearnerChanged, markPlansChanged } from "../learner/_utils/mark-learner-changed";
import {
  WAITING_START,
  outlineSkill,
  waitingGoal,
} from "../library/curriculum/_test-utils/waiting-goals";
import {
  mockDecision,
  mockSearchTerms,
  uniqueWord,
} from "../library/identity/_test-utils/identity-mocks";
import * as plannerLessons from "../plans/_utils/planner-lessons";
import { createGoalPath } from "../plans/create-goal-plan";
import { buildPath } from "../plans/path/build-path";
import { PlanConflictError } from "../plans/plan-conflict";
import { readGenerationManifest } from "./_utils/generation-manifest";
import { admitPlanLessons, createPlanGenerationManifest } from "./speculative-lessons";

vi.mock("../plans/path/build-path", { spy: true });
vi.mock("./_utils/generation-manifest", { spy: true });

async function manifestFixture() {
  const user = await userFixture();
  const fixture = await unplannedCheckpointFixture({ userId: user.id });
  mockSession(user.id);
  await createGoalPath({ goalId: fixture.goal.id, graph: fixture.graph });
  const lessonIds = fixture.lessons.map((lesson) => lesson.id);
  const manifest = await createPlanGenerationManifest({ goalId: fixture.goal.id, lessonIds });

  expect(manifest).not.toBeNull();

  if (!manifest) {
    throw new Error("Expected a selected generation manifest");
  }

  vi.mocked(buildPath).mockClear();
  vi.mocked(readGenerationManifest).mockClear();
  return { ...fixture, lessonIds, manifest, user };
}

async function outlinedWaitingGoal() {
  const skill = await skillFixture();
  const { goal, plan } = await waitingGoal(skill);
  const lessonIds = await outlineSkill(skill);
  return { goal, lessonIds, plan };
}

function markPlanWhileRead({ every = false, planId }: { every?: boolean; planId: string }) {
  const load = plannerLessons.loadGoalPlannerLessons;
  const spy = vi.spyOn(plannerLessons, "loadGoalPlannerLessons");

  const marked = async (input: Parameters<typeof load>[0]) => {
    await db.transaction((tx) => markPlansChanged(tx, { planIds: [planId] }));
    return load(input);
  };

  return every ? spy.mockImplementation(marked) : spy.mockImplementationOnce(marked);
}

describe("parent-issued generation manifests", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(WAITING_START);
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("revalidates only the target whose content version changed", async () => {
    const { goal, lessonIds, manifest } = await manifestFixture();
    const changed = lessonIds[0]!;
    vi.setSystemTime(new Date(WAITING_START.getTime() + 1000));

    await db
      .update(tables.lessons)
      .set({ description: "A revised outline" })
      .where(eq(tables.lessons.id, changed));

    await expect(admitPlanLessons({ goalId: goal.id, lessonIds, manifest })).resolves.toStrictEqual(
      lessonIds,
    );

    expect(readGenerationManifest).toHaveBeenCalledExactlyOnceWith({
      goalId: goal.id,
      lessonIds: [changed],
    });

    expect(buildPath).not.toHaveBeenCalled();
  });

  it("a moved input epoch revalidates the queued targets without planning", async () => {
    const { goal, lessonIds, manifest, user } = await manifestFixture();

    await db.transaction(async (tx) => {
      await markLearnerChanged(tx, { planInputs: true, userId: user.id });
    });

    await expect(
      admitPlanLessons({ goalId: goal.id, lessonIds: lessonIds.slice(0, 1), manifest }),
    ).resolves.toStrictEqual(lessonIds.slice(0, 1));

    expect(readGenerationManifest).toHaveBeenCalledExactlyOnceWith({
      goalId: goal.id,
      lessonIds: lessonIds.slice(0, 1),
    });

    expect(buildPath).not.toHaveBeenCalled();
  });

  it("rejects an initial run's queued lessons after the curriculum swaps its graph", async () => {
    const { goal, graph, lessonIds, manifest } = await manifestFixture();
    const replacement = await skillFixture();

    await createGoalPath({
      goalId: goal.id,
      graph: {
        ...graph,
        skills: [{ ...graph.skills[0]!, name: replacement.name, skillId: replacement.id }],
      },
    });

    await expect(admitPlanLessons({ goalId: goal.id, lessonIds, manifest })).resolves.toStrictEqual(
      [],
    );

    const plan = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    expect(plan.graph).toMatchObject({
      skills: [expect.objectContaining({ skillId: replacement.id })],
    });
  });

  it("rejects a source placement settled after the manifest was issued", async () => {
    const { goal, lessonIds, manifest, plan } = await manifestFixture();
    const settled = lessonIds[0]!;

    await db
      .update(tables.planItems)
      .set({ status: "testedOut" })
      .where(matching.planItems({ lessonId: settled, planId: plan.id }));

    await expect(admitPlanLessons({ goalId: goal.id, lessonIds, manifest })).resolves.toStrictEqual(
      lessonIds.slice(1),
    );

    expect(buildPath).not.toHaveBeenCalled();
  });

  it("admits newly outlined lessons until placement settles their saved stand-in", async () => {
    const { goal, lessonIds, plan } = await outlinedWaitingGoal();
    const saved = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });

    expect(saved.every((item) => item.lessonId === null)).toBe(true);

    vi.mocked(buildPath).mockClear();

    const manifest = await createPlanGenerationManifest({ goalId: goal.id, lessonIds });

    expect(manifest?.targets.map((target) => target.lessonId)).toStrictEqual(lessonIds);

    await expect(admitPlanLessons({ goalId: goal.id, lessonIds, manifest })).resolves.toStrictEqual(
      lessonIds,
    );

    await db
      .update(tables.planItems)
      .set({ status: "testedOut" })
      .where(matching.planItems({ lessonId: { isNull: true }, planId: plan.id }));

    await expect(admitPlanLessons({ goalId: goal.id, lessonIds, manifest })).resolves.toStrictEqual(
      [],
    );

    expect(buildPath).not.toHaveBeenCalled();
  });

  it("issues the manifest from a fresh read when a content write marks the plan while it's read", async () => {
    const { goal, lessonIds, plan } = await outlinedWaitingGoal();
    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const reads = markPlanWhileRead({ planId: plan.id });

    const manifest = await createPlanGenerationManifest({ goalId: goal.id, lessonIds });
    const current = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(current.inputVersion).toBeGreaterThan(before.inputVersion);

    expect(manifest?.basis).toMatchObject({
      inputVersion: current.inputVersion,
      planVersion: current.version,
    });

    expect(manifest?.targets.map((target) => target.lessonId)).toStrictEqual(lessonIds);
    expect(reads).toHaveBeenCalledTimes(2);
  });

  it("still refuses a plan whose inputs keep changing on the second read", async () => {
    const { goal, lessonIds, plan } = await outlinedWaitingGoal();
    const reads = markPlanWhileRead({ every: true, planId: plan.id });

    await expect(createPlanGenerationManifest({ goalId: goal.id, lessonIds })).rejects.toThrow(
      PlanConflictError,
    );

    expect(reads).toHaveBeenCalledTimes(2);
  });

  it("requires the parent's manifest for the same goal and an admitted target", async () => {
    const { goal, lessonIds, manifest } = await manifestFixture();
    const other = await userFixture();

    await expect(
      admitPlanLessons({ goalId: goal.id, lessonIds, manifest: null }),
    ).resolves.toStrictEqual([]);

    await expect(
      admitPlanLessons({ goalId: other.id, lessonIds, manifest }),
    ).resolves.toStrictEqual([]);

    await expect(
      admitPlanLessons({ goalId: goal.id, lessonIds: [other.id], manifest }),
    ).resolves.toStrictEqual([]);

    expect(readGenerationManifest).not.toHaveBeenCalled();
    expect(buildPath).not.toHaveBeenCalled();
  });
});
