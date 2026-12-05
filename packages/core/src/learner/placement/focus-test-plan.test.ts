import { prisma } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { pickInPlacement } from "../../_test-utils/shown-choice";
import { seenQuote } from "../../plans/_test-utils/seen-quote";
import { decidePlanChange } from "../../plans/decide-plan-change";
import { getGoalPlan } from "../../plans/get-goal-plan";
import { getPlanTimeAdvice } from "../../plans/get-time-advice";
import { parsePlanSettings } from "../../plans/planner/plan-state";
import { answerOnboardingQuestion } from "../../view-models/onboarding/answer-onboarding-question";
import { getTodayView } from "../../view-models/today/get-today-view";
import { PLAN_SHOWN, shortPlanExamGoalFixture, startSitting } from "../_test-utils/exam-test-goal";
import { answerPlacementQuestion } from "./answer-placement-question";
import { finishGoalPlacement } from "./finish-goal-placement";
import { readFocusTestRecord } from "./focus-test-state";
import { getGoalPlacement } from "./get-goal-placement";

const DONT_KNOW = { dontKnow: true } as const;
/** The right option, wherever placement shows it. */
const RIGHT = "right" as const;

const MISS_FOURTH = [RIGHT, RIGHT, RIGHT, DONT_KNOW];

/** Answers a sitting's first questions, one subject each in the notice's order, and finishes it. */
async function sit(goalId: string, answers: readonly (typeof DONT_KNOW | typeof RIGHT)[]) {
  let placement = await startSitting(goalId);

  for (const answer of answers) {
    const itemId = placement.next?.itemId ?? "";
    // oxlint-disable-next-line no-await-in-loop -- Each answer decides the next question.
    const picked = answer === RIGHT ? await pickInPlacement({ itemId }) : answer;

    // oxlint-disable-next-line no-await-in-loop -- Each answer decides the next question.
    const result = await answerPlacementQuestion({
      goalId,
      input: { answer: picked, durationMs: 20_000, itemId },
    });

    if (result.status !== "ready") {
      throw new Error(`The answer wasn't taken: ${result.status}`);
    }

    placement = result.placement;
  }

  const result = await finishGoalPlacement({ goalId, input: {} });

  if (result.status !== "ready") {
    throw new Error(`Placement didn't finish: ${result.status}`);
  }

  return result.completion;
}

async function readFocus(goalId: string) {
  const [goal, plan] = await Promise.all([
    prisma.goal.findUniqueOrThrow({ where: { id: goalId } }),
    prisma.plan.findUniqueOrThrow({ where: { goalId } }),
  ]);

  return {
    covered: plan.coveredShare,
    planFocus: parsePlanSettings(plan.settings).focusAreas,
    testFocus: readFocusTestRecord(goal)?.focus ?? null,
  };
}

describe("the Focus test on a plan whose time is short", () => {
  it("sets its suggested focus when the daily time is saved, and says so on the time question", async () => {
    const { goal } = await shortPlanExamGoalFixture();
    const completion = await sit(goal.id, MISS_FOURTH);

    expect(completion.focusTest?.checkpoint?.focus).toMatchObject({
      rows: [{ areas: ["Raciocínio"] }, { areas: ["Atualidades"] }],
      state: "ifTimeShort",
    });

    await expect(readFocus(goal.id)).resolves.toMatchObject({ planFocus: [], testFocus: null });

    await expect(getPlanTimeAdvice({ goalId: goal.id, input: {} })).resolves.toMatchObject({
      advice: {
        focusSubjects: [
          { name: "Raciocínio", shortName: null },
          { name: "Atualidades", shortName: null },
        ],
      },
    });

    await expect(
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { dailyMinutes: 5, question: "schedule", timeZone: "UTC" },
      }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(readFocus(goal.id)).resolves.toMatchObject({
      planFocus: ["Raciocínio", "Atualidades"],
      testFocus: ["Raciocínio", "Atualidades"],
    });

    const revealed = await getGoalPlan(goal.id);

    expect(revealed).toMatchObject({
      plan: { focusTest: { state: "checked", suggestsFocus: true } },
    });

    expect(
      revealed.status === "ready"
        ? revealed.plan.areas
            .filter((area) => area.focused && !area.partOf)
            .map((area) => area.name)
        : [],
    ).toStrictEqual(["Raciocínio", "Atualidades"]);
  });

  it("proposes its focus on a plan the learner has seen, once, and keeps it when applied", async () => {
    const { goal, plan } = await shortPlanExamGoalFixture({ goal: PLAN_SHOWN });
    const completion = await sit(goal.id, [DONT_KNOW]);
    const focus = completion.focusTest?.checkpoint?.focus;

    expect(focus).toMatchObject({
      proposal: {
        operations: [{ areas: ["Direito", "Português"], kind: "focusAreas" }],
        source: "focusTest",
        status: "proposed",
      },
      state: "proposed",
    });

    await finishGoalPlacement({ goalId: goal.id, input: {} });

    await expect(
      prisma.planChange.count({ where: { planId: plan.id, status: "proposed" } }),
    ).resolves.toBe(1);

    await expect(
      decidePlanChange({
        changeId: focus?.proposal?.id ?? "",
        goalId: goal.id,
        input: { quote: await seenQuote(focus?.proposal?.id ?? ""), status: "applied" },
      }),
    ).resolves.toMatchObject({ status: "updated" });

    await expect(readFocus(goal.id)).resolves.toMatchObject({
      planFocus: ["Direito", "Português"],
      testFocus: ["Direito", "Português"],
    });

    const after = await finishGoalPlacement({ goalId: goal.id, input: {} });

    expect(after.status === "ready" && after.completion.focusTest?.checkpoint?.focus).toMatchObject(
      { proposal: null, state: "current" },
    );
  });

  it("keeps a device-zone proposal applicable when the goal has no stored time zone", async () => {
    const timeZone = "America/Sao_Paulo";

    const { goal, plan } = await shortPlanExamGoalFixture({
      goal: { ...PLAN_SHOWN, timezone: null },
    });

    const first = await startSitting(goal.id);

    await answerPlacementQuestion({
      goalId: goal.id,
      input: { answer: DONT_KNOW, durationMs: 20_000, itemId: first.next?.itemId ?? "", timeZone },
    });

    const result = await finishGoalPlacement({ goalId: goal.id, input: { timeZone } });

    const proposal = await prisma.planChange.findFirstOrThrow({
      where: { planId: plan.id, status: "proposed" },
    });

    expect(proposal.payload).toMatchObject({ previewBasis: { timeZone } });

    expect(result).toMatchObject({
      completion: { focusTest: { checkpoint: { focus: { proposal: { canApply: true } } } } },
    });

    await expect(getGoalPlacement({ goalId: goal.id, timeZone })).resolves.toMatchObject({
      placement: { focusTest: { checkpoint: { focus: { proposal: { canApply: true } } } } },
    });

    await expect(getTodayView({ goalId: goal.id, timeZone })).resolves.toMatchObject({
      today: { planChange: { canApply: true } },
    });

    await expect(
      decidePlanChange({
        changeId: proposal.id,
        goalId: goal.id,
        input: { quote: await seenQuote(proposal.id), status: "applied", timeZone },
      }),
    ).resolves.toMatchObject({ status: "updated" });
  });

  it("proposes when the daily time was saved but the learner hasn't passed the reveal", async () => {
    const { goal } = await shortPlanExamGoalFixture({
      goal: { ...PLAN_SHOWN, planRevealedAt: null },
    });

    const completion = await sit(goal.id, [DONT_KNOW]);

    expect(completion.focusTest?.checkpoint?.focus).toMatchObject({
      proposal: { source: "focusTest", status: "proposed" },
      state: "proposed",
    });
  });
});
