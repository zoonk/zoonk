import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeGoalPlan } from "./change-goal-plan";
import { createGoalPlan } from "./create-goal-plan";
import { decidePlanChange } from "./decide-plan-change";
import { getGoalPlan } from "./get-goal-plan";
import { previewPlanChange } from "./preview-plan-change";

const TO_CONVERSATION = {
  operations: [{ focus: "conversation" as const, kind: "setLanguageFocus" as const }],
};

const AIMED = { level: "none", targetScore: "B1" };

async function setup(details: Record<string, unknown> = AIMED) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics"],
    skills: [
      { area: "Español", lessons: 0, level: "beginner", size: 4 },
      { area: "Español", lessons: 0, level: "intermediate", size: 4 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 30,
    details,
    kind: "language",
    settings: { startDate: "2020-09-28", stopsAtAim: true },
    targetLanguage: "es",
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  return { goal, plan };
}

function readDetails(goalId: string) {
  return prisma.goal
    .findUniqueOrThrow({ select: { details: true }, where: { id: goalId } })
    .then((goal) => goal.details);
}

async function readPlanFocus(goalId: string) {
  const plan = await getGoalPlan(goalId);
  return plan.status === "ready" ? plan.plan.languageFocus : undefined;
}

describe("a language goal's focus as a plan change", () => {
  it("leans the plan toward speaking, plans it again, and shows it on the plan", async () => {
    const { goal, plan } = await setup();

    await expect(readPlanFocus(goal.id)).resolves.toBe("balanced");

    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const result = await changeGoalPlan({ goalId: goal.id, input: TO_CONVERSATION });

    expect(result).toMatchObject({ change: { canUndo: true }, status: "applied" });

    await expect(readDetails(goal.id)).resolves.toMatchObject({
      languageFocus: "conversation",
      targetScore: "B1",
    });

    await expect(readPlanFocus(goal.id)).resolves.toBe("conversation");

    const after = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(after.inputsKey).not.toBe(before.inputsKey);
  });

  it("previews the change without saving it", async () => {
    const { goal } = await setup();
    const preview = await previewPlanChange({ goalId: goal.id, input: TO_CONVERSATION });

    expect(preview.status).toBe("ready");
    await expect(readDetails(goal.id)).resolves.not.toHaveProperty("languageFocus");
  });

  it("puts the focus back when the learner undoes the change", async () => {
    const { goal } = await setup();
    const result = await changeGoalPlan({ goalId: goal.id, input: TO_CONVERSATION });
    const change = result.status === "applied" ? result.change : null;

    await decidePlanChange({
      changeId: change?.id ?? "",
      goalId: goal.id,
      input: { status: "undone" },
    });

    await expect(readPlanFocus(goal.id)).resolves.toBe("balanced");
  });

  it.each([
    { details: { level: "none", reason: "certificate" }, kind: "language" as const },
    { details: { level: "none", reason: "Pass the DELE B2" }, kind: "language" as const },
    { details: { level: "none" }, kind: "learn" as const },
  ])(
    "refuses a focus for a goal that can't have one ($kind, $details.reason)",
    async ({ details, kind }) => {
      const { goal } = await setup(details);
      await prisma.goal.update({ data: { kind }, where: { id: goal.id } });

      await expect(
        changeGoalPlan({ goalId: goal.id, input: TO_CONVERSATION }),
      ).resolves.toStrictEqual({ error: "notLanguage", status: "invalid" });

      await expect(readPlanFocus(goal.id)).resolves.toBeNull();
    },
  );
});
