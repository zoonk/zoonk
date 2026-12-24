import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { isJsonObject } from "@zoonk/utils/json";
import { describe, expect, it } from "vitest";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { changeGoalPath } from "../../plans/change-goal-plan";
import { ENERGY_PER_CORRECT } from "../../progress/energy";
import {
  PLAN_SHOWN,
  examTestGoalFixture,
  shortPlanExamGoalFixture,
  startSitting,
} from "../_test-utils/exam-test-goal";
import { loadPlacementPlan } from "../_utils/goal-skill-graph";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { getGoalPlacement } from "./get-goal-placement";

async function readProgress(userId: string) {
  const [energy, daily] = await Promise.all([
    prisma.orm.public.UserProgress.where({ userId }).first(),
    prisma.orm.public.DailyProgress.where({ userId }).aggregate((aggregate) => ({
      correctAnswers: aggregate.sum("correctAnswers"),
      incorrectAnswers: aggregate.sum("incorrectAnswers"),
      timeSpentSeconds: aggregate.sum("timeSpentSeconds"),
    })),
  ]);

  return { energy: energy?.currentEnergy ?? 0, ...daily };
}

describe("overlapping Focus tests", () => {
  it.each([false, true])(
    "rewards an answer only in its own sitting (other finishes first: %s)",
    async (otherFirst) => {
      const { blueprint, goal, plan, skills, user } = await examTestGoalFixture({
        goal: PLAN_SHOWN,
        subjects: [{ items: 8, name: "Math", questions: 10 }],
      });

      const other = await goalFixture({
        ...PLAN_SHOWN,
        examBlueprintId: blueprint.id,
        kind: "exam",
        targetDate: goal.targetDate,
        userId: user.id,
      });

      const otherPlan = await planFixture({
        goalId: other.id,
        graph: isJsonObject(plan.graph) ? plan.graph : {},
        placementPreparedAt: new Date(),
      });

      await Promise.all(
        skills.map((skill, position) =>
          planItemFixture({ planId: otherPlan.id, position, skillId: skill.id, stage: 1 }),
        ),
      );

      const started = await startSitting(goal.id);
      await startSitting(other.id);

      await expect(
        answerPlacementQuestion({
          goalId: goal.id,
          input: {
            answer: await pickInPlacement({ itemId: started.next?.itemId ?? "" }),
            durationMs: 20_000,
            itemId: started.next?.itemId ?? "",
          },
        }),
      ).resolves.toMatchObject({ status: "ready" });

      await expect(getGoalPlacement({ goalId: other.id })).resolves.toMatchObject({
        placement: { focusTest: { sitting: { answered: 0 }, subjects: [{ asked: 1 }] } },
      });

      const order = otherFirst ? [other.id, goal.id] : [goal.id, other.id];

      await expect(finishGoalPlacement({ goalId: order[0]!, input: {} })).resolves.toMatchObject({
        status: "ready",
      });

      await expect(finishGoalPlacement({ goalId: order[1]!, input: {} })).resolves.toMatchObject({
        status: "ready",
      });

      await expect(readProgress(user.id)).resolves.toMatchObject({
        correctAnswers: 1,
        energy: ENERGY_PER_CORRECT,
        incorrectAnswers: 0,
        timeSpentSeconds: 20,
      });

      await expect(
        prisma.orm.public.LearningEvent.where({ lessonKind: "focusTest", userId: user.id })
          .select("energyDelta", "goalId")
          .all(),
      ).resolves.toStrictEqual([{ energyDelta: ENERGY_PER_CORRECT, goalId: goal.id }]);
    },
  );
});

describe("a Focus test closed after a plan edit", () => {
  it("rewards the sitting's answer once even when its subject was skipped before finishing", async () => {
    const { goal, user } = await shortPlanExamGoalFixture({
      goal: { ...PLAN_SHOWN, timezone: "UTC" },
    });

    const started = await startSitting(goal.id);
    const itemId = started.next?.itemId ?? "";
    const subject = started.focusTest?.sitting?.subject?.name ?? "";
    const answered = await prisma.orm.public.Item.where({ id: itemId }).firstOrThrow();

    await expect(
      answerPlacementQuestion({
        goalId: goal.id,
        input: { answer: await pickInPlacement({ itemId }), durationMs: 20_000, itemId },
      }),
    ).resolves.toMatchObject({ status: "ready" });

    await expect(
      changeGoalPath({
        goalId: goal.id,
        input: { operations: [{ areas: [subject], kind: "skipAreas" }] },
      }),
    ).resolves.toMatchObject({ status: "applied" });

    const remaining = await loadPlacementPlan(goal.id);

    expect(remaining.skills.some((skill) => skill.id === answered.skillId)).toBe(false);

    await expect(finishGoalPlacement({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      completion: { focusTest: { sitting: null } },
      status: "ready",
    });

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    await expect(readProgress(user.id)).resolves.toMatchObject({
      correctAnswers: 1,
      energy: ENERGY_PER_CORRECT,
      incorrectAnswers: 0,
      timeSpentSeconds: 20,
    });

    await expect(
      prisma.orm.public.LearningEvent.where({ lessonKind: "focusTest", userId: user.id })
        .select("correctAnswers", "energyDelta", "seconds")
        .all(),
    ).resolves.toStrictEqual([{ correctAnswers: 1, energyDelta: ENERGY_PER_CORRECT, seconds: 20 }]);
  });
});
