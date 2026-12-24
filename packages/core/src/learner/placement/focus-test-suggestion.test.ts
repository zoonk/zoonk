import { and, found, jsonAt, prisma } from "@zoonk/db";
import { planChangeFixture } from "@zoonk/testing/fixtures/goals";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it, vi } from "vitest";
import { loadPlanChangeView } from "../../plans/_utils/owned-plan";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import * as proposals from "../../plans/path/edit-path";
import { PLAN_SHOWN, shortPlanExamGoalFixture, startSitting } from "../_test-utils/exam-test-goal";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { NEW_FOCUS_TEST_RECORD, readFocusTestRecord } from "./focus-test-state";
import { getGoalPlacement } from "./get-goal-placement";

const TIME_ZONE = "UTC";
const SHOWN = { ...PLAN_SHOWN, timezone: TIME_ZONE };

async function sit(goalId: string, answers: number) {
  let placement = await startSitting(goalId);

  for (let index = 0; index < answers && placement.next; index += 1) {
    // oxlint-disable-next-line no-await-in-loop -- Each answer decides the next question.
    const result = await answerPlacementQuestion({
      goalId,
      input: { answer: { dontKnow: true }, durationMs: 20_000, itemId: placement.next.itemId },
    });

    if (result.status !== "ready") {
      throw new Error(result.status);
    }

    placement = result.placement;
  }

  const result = await finishGoalPlacement({ goalId, input: {} });

  return result.status === "ready"
    ? (result.completion.focusTest?.checkpoint?.focus ?? null)
    : null;
}

async function read(goalId: string) {
  const [view, changes] = await Promise.all([
    getGoalPlacement({ goalId }),
    prisma.orm.public.PlanChange.where((row, tools) =>
      and(
        jsonAt(tools, row.payload, ["source"]).eq("focusTest"),
        row.plan.some((planRow) => planRow.goalId.eq(goalId)),
      ),
    )
      .orderBy((row) => row.createdAt.asc())
      .select("status")
      .all(),
  ]);

  const focus = view.status === "ready" ? view.placement.focusTest?.checkpoint?.focus : null;
  return { changes: changes.map((change) => change.status), focus: focus?.state ?? null };
}

async function chooseFocus(goalId: string, areas: string[]) {
  const result = await changeGoalPath({
    goalId,
    input: { operations: [{ areas, kind: "focusAreas" }] },
  });

  return result.status === "applied" ? result.changeId : "";
}

describe("the checkpoint's focus, read from the plan and the test's proposals", () => {
  it("keeps a returning learner's first answer suggested until the sitting closes", async () => {
    const { goal } = await shortPlanExamGoalFixture({
      goal: { ...SHOWN, details: { ...SHOWN.details, placementDeclined: true } },
    });

    const sitting = await startSitting(goal.id);

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: { dontKnow: true }, durationMs: 20_000, itemId: sitting.next!.itemId },
      }),
    ).resolves.toMatchObject({
      placement: { focusTest: { checkpoint: { focus: { proposal: null, state: "suggested" } } } },
      status: "ready",
    });

    await expect(read(goal.id)).resolves.toStrictEqual({ changes: [], focus: "suggested" });

    const open = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(readFocusTestRecord(open)?.sitting).not.toBeNull();

    await expect(finishGoalPlacement({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      completion: {
        focusTest: {
          checkpoint: {
            focus: { proposal: { source: "focusTest", status: "proposed" }, state: "proposed" },
          },
        },
      },
      status: "ready",
    });

    await expect(read(goal.id)).resolves.toStrictEqual({
      changes: ["proposed"],
      focus: "proposed",
    });
  });

  it.each(["removed"] as const)(
    "proposes again once the learner's own focus that replaced its proposal is %s",
    async () => {
      const { goal } = await shortPlanExamGoalFixture({ goal: SHOWN });

      await expect(sit(goal.id, 1)).resolves.toMatchObject({ state: "proposed" });

      await chooseFocus(goal.id, ["Informática"]);

      await expect(read(goal.id)).resolves.toStrictEqual({
        changes: ["replaced"],
        focus: "handPicked",
      });

      await chooseFocus(goal.id, []);

      await expect(read(goal.id)).resolves.toStrictEqual({
        changes: ["replaced"],
        focus: "suggested",
      });

      await expect(sit(goal.id, 0)).resolves.toMatchObject({ state: "proposed" });
      await expect(read(goal.id)).resolves.toMatchObject({ changes: ["replaced", "proposed"] });
    },
  );

  it("offers a new test suggestion without replacing a focus the learner chose", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    await chooseFocus(goal.id, ["Informática"]);

    const focus = await sit(goal.id, 1);

    expect(focus).toMatchObject({ proposal: { canApply: true }, state: "proposed" });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: ["Informática"] } });
  });

  it("allows an empty plan focus despite stored ownership left by an earlier writer", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const current = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();
    const details = isJsonObject(current.details) ? current.details : {};
    const record = readFocusTestRecord(current) ?? NEW_FOCUS_TEST_RECORD;

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        details: { ...details, focusTest: { ...record, focus: ["Ética"] } },
      }),
    );

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: [] } });

    await expect(
      proposals.proposePathChange({
        goalId: goal.id,
        operations: [{ areas: ["Direito", "Português"], kind: "focusAreas" }],
        reason: "",
        source: "focusTest",
      }),
    ).resolves.toMatchObject({ status: "proposed" });

    const admitted = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(readFocusTestRecord(admitted)?.focus).toStrictEqual(["Ética"]);
  });

  it("proposes with no focus after the test's earlier applied focus was replaced and removed", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const focus = await sit(goal.id, 1);

    await expect(
      decidePathChange({
        changeId: focus!.proposal!.id,
        decision: { quote: focus!.proposal!.quote, status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(chooseFocus(goal.id, ["Ética"])).resolves.not.toBe("");

    const replaced = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: [], kind: "focusAreas" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: [] } });

    await expect(read(goal.id)).resolves.toStrictEqual({
      changes: ["applied"],
      focus: "suggested",
    });

    await expect(sit(goal.id, 0)).resolves.toMatchObject({ state: "proposed" });

    await expect(read(goal.id)).resolves.toStrictEqual({
      changes: ["applied", "proposed"],
      focus: "proposed",
    });

    expect(readFocusTestRecord(replaced)?.focus).toBeNull();
  });

  it("restores test ownership when the learner undoes their own replacement", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const focus = await sit(goal.id, 1);

    await expect(
      decidePathChange({
        changeId: focus!.proposal!.id,
        decision: { quote: focus!.proposal!.quote, status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const own = await chooseFocus(goal.id, ["Ética"]);

    await expect(
      decidePathChange({ changeId: own, decision: { status: "undone" }, goalId: goal.id }),
    ).resolves.toMatchObject({ status: "updated" });

    const restored = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    const areas = focus!.rows.flatMap((row) => row.areas);

    expect(readFocusTestRecord(restored)?.focus).toStrictEqual(areas);

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: areas } });

    await expect(read(goal.id)).resolves.toStrictEqual({ changes: ["applied"], focus: "current" });

    await expect(
      proposals.proposePathChange({
        goalId: goal.id,
        operations: [{ areas: ["Informática", "Raciocínio"], kind: "focusAreas" }],
        reason: "",
        source: "focusTest",
      }),
    ).resolves.toMatchObject({ status: "proposed" });
  });

  it("keeps test ownership through an unrelated change and Undo", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const focus = await sit(goal.id, 1);

    await decidePathChange({
      changeId: focus!.proposal!.id,
      decision: { quote: focus!.proposal!.quote, status: "applied" },
      goalId: goal.id,
    });

    const edited = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ bias: "harder", kind: "setDifficultyBias" }] },
    });

    if (edited?.status !== "applied" || !edited.change) {
      throw new Error(`Expected an applied change, received ${edited?.status}`);
    }

    await expect(
      decidePathChange({
        changeId: edited.change.id,
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const areas = focus!.rows.flatMap((row) => row.areas);
    const restored = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(readFocusTestRecord(restored)?.focus).toStrictEqual(areas);

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: areas } });

    await expect(read(goal.id)).resolves.toStrictEqual({ changes: ["applied"], focus: "current" });
  });

  it("restores the earlier test focus and ownership when its next proposal is undone", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const areas = ["Português", "Ética"];

    const earlier = await proposals.proposePathChange({
      goalId: goal.id,
      operations: [{ areas, kind: "focusAreas" }],
      reason: "",
      source: "focusTest",
    });

    expect(earlier).toMatchObject({ status: "proposed" });

    if (earlier?.status !== "proposed") {
      throw new Error(`Expected a proposal, received ${earlier?.status}`);
    }

    const offered = await loadPlanChangeView(earlier.changeId);

    await expect(
      decidePathChange({
        changeId: earlier.changeId,
        decision: { quote: offered.quote, status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const focus = await sit(goal.id, 1);

    expect(focus).toMatchObject({ state: "proposed" });

    await expect(
      decidePathChange({
        changeId: focus!.proposal!.id,
        decision: { quote: focus!.proposal!.quote, status: "applied" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(
      decidePathChange({
        changeId: focus!.proposal!.id,
        decision: { status: "undone" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ status: "updated" });

    const restored = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(readFocusTestRecord(restored)?.focus).toStrictEqual(areas);

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ settings: { focusAreas: areas } });

    await expect(read(goal.id)).resolves.toStrictEqual({
      changes: ["applied", "undone"],
      focus: "declined",
    });
  });

  it.each(["declined"] as const)(
    "keeps an in-flight completion from proposing a set the learner just %s",
    async (status) => {
      const { goal } = await shortPlanExamGoalFixture({ goal: SHOWN });
      const placement = await startSitting(goal.id);

      await answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: { dontKnow: true }, durationMs: 20_000, itemId: placement.next!.itemId },
      });

      const paused = Promise.withResolvers<null>();
      const resume = Promise.withResolvers<null>();
      const original = proposals.proposePathChange;

      const spy = vi.spyOn(proposals, "proposePathChange").mockImplementationOnce(async (input) => {
        paused.resolve(null);
        await resume.promise;
        return original(input);
      });

      const slow = finishGoalPlacement({ goalId: goal.id, input: {} });

      try {
        await paused.promise;
        const fast = await finishGoalPlacement({ goalId: goal.id, input: {} });

        if (fast.status !== "ready") {
          throw new Error(fast.status);
        }

        const changeId = fast.completion.focusTest!.checkpoint!.focus!.proposal!.id;

        await expect(
          decidePathChange({ changeId, decision: { status }, goalId: goal.id }),
        ).resolves.toMatchObject({ status: "updated" });
      } finally {
        resume.resolve(null);
        await slow.finally(() => spy.mockRestore());
      }

      await expect(read(goal.id)).resolves.toStrictEqual({ changes: [status], focus: "declined" });

      await expect(slow).resolves.toMatchObject({
        completion: { focusTest: { checkpoint: { focus: { proposal: null, state: "declined" } } } },
        status: "ready",
      });
    },
  );

  it("keeps a dismissed suggestion dismissed after the test proposed other subjects", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: SHOWN });
    const dismissedAt = new Date(Date.now() - MS_PER_DAY);

    await planChangeFixture({
      createdAt: dismissedAt,
      payload: {
        operations: [{ areas: ["Direito", "Português"], kind: "focusAreas" }],
        source: "focusTest",
      },
      planId: plan.id,
      status: "declined",
    });

    await planChangeFixture({
      createdAt: new Date(dismissedAt.getTime() + 1),
      payload: { operations: [{ areas: ["Ética"], kind: "focusAreas" }], source: "focusTest" },
      planId: plan.id,
      status: "undone",
    });

    await expect(sit(goal.id, 1)).resolves.toMatchObject({
      proposal: null,
      rows: [{ areas: ["Direito"] }, { areas: ["Português"] }],
      state: "declined",
    });

    await expect(read(goal.id)).resolves.toStrictEqual({
      changes: ["declined", "undone"],
      focus: "declined",
    });
  });
});
