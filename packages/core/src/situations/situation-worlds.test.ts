import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { holdSituationWorldLock, waitForBlockedStatement } from "../_test-utils/learner-lock";
import { mockSession } from "../_test-utils/mock-session";
import { goldenSituations } from "../library/simulations/situation-fixtures";
import { type Situation, type SituationChoice } from "../library/steps/contract/simulation-content";
import { keepSituationRun } from "./keep-situation-run";
import { listExplorations } from "./list-explorations";
import { listSituationWorlds } from "./list-situation-worlds";
import { restartSituationWorld } from "./restart-situation-world";
import { saveExploration } from "./save-exploration";
import { saveSituationRule } from "./save-situation-rule";

const buy = (save: number): SituationChoice[] => [{ beat: "jan", inputs: { save }, move: "buy" }];

const pizza = (move: string): SituationChoice[] => [{ beat: "abr", inputs: {}, move }];

/** April's lesson with May only while something is saved: with nothing saved it skips to June. */
function savedMaySituation(): Situation {
  const { casaAbril } = goldenSituations;
  const [april] = casaAbril.beats;

  if (!april) {
    throw new Error("casaAbril has an April beat");
  }

  const skip = {
    beat: "jun",
    op: "goto",
    when: { left: "reserve", op: "eq", right: "0" },
  } as const;

  return {
    ...casaAbril,
    beats: [
      { ...april, moves: april.moves.map((move) => ({ ...move, ops: [...move.ops, skip] })) },
      { ...april, id: "mai", turn: 1 },
      { ...april, id: "jun", turn: 2 },
    ],
  };
}

async function situationLesson(
  lessonAttrs: { ownerId?: string; visibility?: "private" } = {},
  situation: Situation = goldenSituations.parcelamento,
) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    specStatus: "completed",
    ...lessonAttrs,
  });

  const step = await libraryStepFixture({
    content: { screen: { kind: "run" }, situation },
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
  it("keeps what the server's replay carries, replaying a lesson from where it started", async () => {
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

    expect(next).toMatchObject({ status: "kept", world: { values: [{ value: 0 }] } });

    expect(next.status === "kept" && next.world.decisions).toStrictEqual([
      expect.objectContaining({ label: "Máquina em 6x", lessonId: lesson.id, turn: "jan" }),
    ]);
  });

  it("runs the next situation of the world on the installments the last one left running", async () => {
    const [{ goal }, first, second] = await Promise.all([
      learner(),
      situationLesson(),
      situationLesson({}, goldenSituations.casaAbril),
    ]);

    const keep = (stepId: string, choices: SituationChoice[]) =>
      keepSituationRun({ goalId: goal.id, input: { choices, stepId } });

    await expect(keep(first.step.id, buy(6000))).resolves.toMatchObject({
      world: {
        pending: [{ label: "Máquina de lavar", record: "parcela", remaining: 3 }],
        values: [{ quantity: "reserve", value: 1000 }],
      },
    });

    const large = [{ beat: "abr", inputs: {}, move: "large" }];

    await expect(keep(second.step.id, large)).resolves.toMatchObject({
      world: { pending: [], values: [{ quantity: "reserve", value: 0 }] },
    });
  });

  it("replays every later decision on what a replayed lesson now leaves", async () => {
    const [{ goal }, first, second] = await Promise.all([
      learner(),
      situationLesson(),
      situationLesson({}, goldenSituations.casaAbril),
    ]);

    const keep = (stepId: string, choices: SituationChoice[]) =>
      keepSituationRun({ goalId: goal.id, input: { choices, stepId } });

    await keep(first.step.id, buy(6000));
    await keep(second.step.id, pizza("large"));

    const replayed = await keep(first.step.id, [{ beat: "jan", inputs: {}, move: "wait" }]);

    expect(replayed).toMatchObject({
      status: "kept",
      world: {
        decisions: [
          { lessonId: second.lesson.id, start: { pending: [], values: { reserve: 0 } } },
          { label: "Sem a máquina", lessonId: first.lesson.id, start: null },
        ],
        dropped: [],
        pending: [],
        values: [{ quantity: "reserve", value: 0 }],
      },
    });
  });

  it("drops a later decision that no longer applies until its lesson is played again", async () => {
    const [{ goal }, first, second] = await Promise.all([
      learner(),
      situationLesson(),
      situationLesson({}, savedMaySituation()),
    ]);

    const keep = (stepId: string, choices: SituationChoice[]) =>
      keepSituationRun({ goalId: goal.id, input: { choices, stepId } });

    const everyMonth = ["abr", "mai", "jun"].map((beat) => ({ beat, inputs: {}, move: "home" }));

    await keep(first.step.id, buy(6000));

    await expect(keep(second.step.id, everyMonth)).resolves.toMatchObject({
      world: { decisions: [{ lessonId: second.lesson.id }, { lessonId: first.lesson.id }] },
    });

    const replayed = await keep(first.step.id, buy(3000));

    expect(replayed).toMatchObject({
      status: "kept",
      world: {
        decisions: [{ lessonId: first.lesson.id }],
        dropped: [{ lessonId: second.lesson.id, stepId: second.step.id }],
        values: [{ quantity: "reserve", value: 0 }],
      },
    });

    const skipped = [
      { beat: "abr", inputs: {}, move: "home" },
      { beat: "jun", inputs: {}, move: "home" },
    ];

    await expect(keep(second.step.id, skipped)).resolves.toMatchObject({
      world: {
        decisions: [{ lessonId: second.lesson.id }, { lessonId: first.lesson.id }],
        dropped: [],
      },
    });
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

  it("keeps both a kept run and a saved rule that land at the same moment", async () => {
    const [{ goal }, { step }] = await Promise.all([learner(), situationLesson()]);
    const rule = { action: "keep", slot: "reserveRule", stepId: step.id, trigger: "onBuy" };

    await keepSituationRun({ goalId: goal.id, input: { choices: buy(6000), stepId: step.id } });

    const row = await prisma.situationWorld.findUniqueOrThrow({
      where: { goalWorld: { goalId: goal.id, worldId: "minhaCasa" } },
    });

    const held = holdSituationWorldLock(row.id);
    const holder = await held.pid;

    const both = Promise.all([
      keepSituationRun({ goalId: goal.id, input: { choices: buy(3000), stepId: step.id } }),
      saveSituationRule({ goalId: goal.id, input: { ...rule, value: 3000 } }),
    ]);

    await waitForBlockedStatement(holder, /situation_worlds|FROM users WHERE id/u, 2);
    held.release();
    await Promise.all([both, held.done]);

    const [world] = await listSituationWorlds({ goalId: goal.id }).then((listed) =>
      listed.status === "ready" ? listed.worlds : [],
    );

    expect(world).toMatchObject({
      decisions: [{ choices: buy(3000) }],
      rules: [{ slot: "reserveRule", value: 3000 }],
      values: [{ quantity: "reserve", value: 0 }],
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
