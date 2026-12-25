import { db, eq, foundRow, tables } from "@zoonk/db";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { decidePathChange } from "../../plans/path/decide-path-change";
import { proposePathChange } from "../../plans/path/edit-path";
import { parsePlanSettings } from "../../plans/path/plan-state";
import { PLAN_SHOWN, shortPlanExamGoalFixture, startSitting } from "../_test-utils/exam-test-goal";
import { answerPlacementQuestion } from "./answer-placement-question";
import { readFocusTestRecord } from "./focus-test-state";

async function legacyGoalFixture() {
  const { goal, plan, user } = await shortPlanExamGoalFixture({
    goal: { ...PLAN_SHOWN, timezone: "UTC" },
  });

  await db
    .update(tables.goals)
    .set({ details: PLAN_SHOWN.details })
    .where(eq(tables.goals.id, goal.id));

  const areas = ["Direito"];

  const original = await planChangeFixture({
    payload: { operations: [{ areas, kind: "focusAreas" }], source: "learner" },
    planId: plan.id,
    status: "applied",
  });

  await learningEventFixture({
    contentIds: {
      focusTestScore: JSON.stringify({ focusAreas: areas }),
      planChangeId: original.id,
    },
    goalId: goal.id,
    lessonKind: "focusTest",
    userId: user.id,
  });

  await db
    .update(tables.plans)
    .set({ settings: { ...parsePlanSettings(plan.settings), focusAreas: areas } })
    .where(eq(tables.plans.id, plan.id));

  return { areas, goal, plan };
}

describe("a legacy Focus test's ownership", () => {
  it("derives ownership on the first sitting after an unrelated change and Undo", async () => {
    const { goal, plan, areas } = await legacyGoalFixture();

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

    const undone = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    await startSitting(goal.id);
    const started = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
    const restored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(readFocusTestRecord(started)?.focus).toStrictEqual(areas);
    expect(parsePlanSettings(restored.settings).focusAreas).toStrictEqual(areas);
    expect(readFocusTestRecord(undone)).toBeNull();
  });

  it.each([
    { editFocus: false, oldSnapshot: false },
    { editFocus: true, oldSnapshot: false },
    { editFocus: false, oldSnapshot: true },
    { editFocus: true, oldSnapshot: true },
  ])(
    "restores legacy ownership after a first test write: %j",
    async ({ editFocus, oldSnapshot }) => {
      const { goal, plan, areas } = await legacyGoalFixture();

      const edited = await changeGoalPath({
        goalId: goal.id,
        input: {
          operations: editFocus
            ? [{ areas: ["Ética"], kind: "focusAreas" }]
            : [{ bias: "harder", kind: "setDifficultyBias" }],
        },
      });

      if (edited?.status !== "applied" || !edited.change) {
        throw new Error(`Expected an applied change, received ${edited?.status}`);
      }

      const snapshot = foundRow(
        await db.query.planChangeSnapshots.findFirst({ where: { changeId: edited.change.id } }),
      );

      if (oldSnapshot && isJsonObject(snapshot.plan)) {
        const { testFocus: _testFocus, ...oldPlan } = snapshot.plan;

        await db
          .update(tables.planChangeSnapshots)
          .set({ plan: oldPlan })
          .where(eq(tables.planChangeSnapshots.changeId, edited.change.id));
      }

      const placement = await startSitting(goal.id);

      if (!editFocus) {
        if (!placement.next) {
          throw new Error("Expected a test question");
        }

        const answered = await answerPlacementQuestion({
          goalId: goal.id,
          input: { answer: { dontKnow: true }, durationMs: 20_000, itemId: placement.next.itemId },
        });

        if (answered.status !== "ready") {
          throw new Error(`Expected a saved answer, received ${answered.status}`);
        }
      }

      const started = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

      expect(readFocusTestRecord(started)?.focus).toStrictEqual(editFocus ? null : areas);

      await expect(
        decidePathChange({
          changeId: edited.change.id,
          decision: { status: "undone" },
          goalId: goal.id,
        }),
      ).resolves.toMatchObject({ status: "updated" });

      const undone = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));
      const restored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

      expect(readFocusTestRecord(undone)?.focus).toStrictEqual(areas);
      expect(parsePlanSettings(restored.settings).focusAreas).toStrictEqual(areas);

      await expect(
        proposePathChange({
          goalId: goal.id,
          operations: [{ areas: ["Informática", "Raciocínio"], kind: "focusAreas" }],
          reason: "",
          source: "focusTest",
        }),
      ).resolves.toMatchObject({ status: "proposed" });

      expect(snapshot.plan).not.toHaveProperty("testFocus");
    },
  );
});
