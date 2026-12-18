import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { goldenSituations } from "../library/simulations/situation-fixtures";
import { type SituationChoice } from "../library/steps/contract/simulation-content";
import { keepSituationRun } from "./keep-situation-run";
import { listExplorations } from "./list-explorations";
import { listSituationWorlds } from "./list-situation-worlds";
import { restartSituationWorld } from "./restart-situation-world";
import { saveExploration } from "./save-exploration";
import { saveSituationRule } from "./save-situation-rule";

const buy = (save: number): SituationChoice[] => [{ beat: "jan", inputs: { save }, move: "buy" }];

async function situationLesson(lessonAttrs: { ownerId?: string; visibility?: "private" } = {}) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    specStatus: "completed",
    ...lessonAttrs,
  });

  const step = await libraryStepFixture({
    content: { screen: { kind: "run" }, situation: goldenSituations.parcelamento },
    kind: "simulation",
    lessonId: lesson.id,
    position: 0,
  });

  return { lesson, step };
}

async function learner() {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  mockSession(user.id);
  return { goal, user };
}

describe("situation worlds", () => {
  it("keeps what the server's replay carries, starting the next run from it", async () => {
    const [{ goal }, { lesson, step }] = await Promise.all([learner(), situationLesson()]);

    const keep = (choices: SituationChoice[]) =>
      keepSituationRun({ goalId: goal.id, input: { choices, stepId: step.id } });

    await expect(keep(buy(6000))).resolves.toMatchObject({
      status: "kept",
      world: {
        values: [{ label: "Guardado", quantity: "reserve", value: 1000 }],
        worldId: "minhaCasa",
      },
    });

    const next = await keep(buy(3000));

    expect(next).toMatchObject({ status: "kept", world: { values: [{ value: 1000 }] } });

    expect(next.status === "kept" && next.world.decisions).toStrictEqual([
      expect.objectContaining({ label: "Máquina em 6x", lessonId: lesson.id, turn: "jan" }),
    ]);
  });

  it("refuses moves the situation doesn't have, another learner's private lesson and goal", async () => {
    const [{ goal }, { step }] = await Promise.all([learner(), situationLesson()]);

    await expect(
      keepSituationRun({ goalId: goal.id, input: { choices: buy(500), stepId: step.id } }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(listSituationWorlds({ goalId: goal.id })).resolves.toStrictEqual({
      status: "ready",
      worlds: [],
    });

    const owner = await userFixture();
    const hidden = await situationLesson({ ownerId: owner.id, visibility: "private" });

    await expect(
      keepSituationRun({ goalId: goal.id, input: { choices: buy(0), stepId: hidden.step.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await learner();

    await expect(
      keepSituationRun({ goalId: goal.id, input: { choices: buy(0), stepId: step.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("keeps the learner's rule when the world starts over", async () => {
    const [{ goal }, { step }] = await Promise.all([learner(), situationLesson()]);
    const rule = { action: "keep", slot: "reserveRule", stepId: step.id, trigger: "onBuy" };

    await keepSituationRun({ goalId: goal.id, input: { choices: buy(6000), stepId: step.id } });

    await expect(
      saveSituationRule({ goalId: goal.id, input: { ...rule, value: 500 } }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await saveSituationRule({ goalId: goal.id, input: { ...rule, value: 3000 } });

    await expect(
      restartSituationWorld({ goalId: goal.id, worldId: "minhaCasa" }),
    ).resolves.toMatchObject({
      status: "restarted",
      world: {
        decisions: [],
        rules: [{ beforeTrigger: "Quando eu", triggerLabel: "parcelar", value: 3000 }],
        values: [],
      },
    });
  });
});

describe("exploration inputs", () => {
  it("reopen per goal and never leak to another goal", async () => {
    const [{ goal, user }, { step }] = await Promise.all([learner(), situationLesson()]);
    const other = await goalFixture({ userId: user.id });
    const values = { choices: buy(3000) };

    await expect(
      saveExploration({ goalId: goal.id, input: { stepId: step.id, values } }),
    ).resolves.toStrictEqual({ status: "saved" });

    await saveExploration({
      goalId: goal.id,
      input: { stepId: step.id, values: { choices: buy(0) } },
    });

    await expect(listExplorations({ goalId: goal.id, stepIds: [step.id] })).resolves.toMatchObject({
      explorations: [{ stepId: step.id, values: { choices: buy(0) } }],
    });

    await expect(listExplorations({ goalId: other.id, stepIds: [step.id] })).resolves.toMatchObject(
      { explorations: [] },
    );
  });
});
