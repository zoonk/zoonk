import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { setUpPlanInSteps } from "./_test-utils/set-up-plan";
import { changeGoalPlan } from "./change-goal-plan";
import { createGoalPlan } from "./create-goal-plan";
import { decidePlanChange } from "./decide-plan-change";
import { getGoalPlan } from "./get-goal-plan";
import { getPlanTimeAdvice } from "./get-time-advice";
import { previewPlanChange } from "./preview-plan-change";
import { refreshGoalPlan } from "./refresh-goal-plan";

/** New language plans stop at their aim; plans laid out before that rule have no setting. */
const NEW_PLAN = { stopsAtAim: true };
const OLDER_PLAN = {};

async function setup(details: Record<string, unknown>, settings: Record<string, unknown>) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics"],
    skills: [
      { area: "Italiano", lessons: 0, level: "beginner", size: 4 },
      { area: "Italiano", lessons: 0, level: "beginner", size: 4 },
      { area: "Italiano", lessons: 0, level: "intermediate", size: 4 },
      { area: "Italiano", lessons: 0, level: "advanced", size: 4 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 30,
    details,
    kind: "language",
    settings: { startDate: "2020-09-28", ...settings },
    targetLanguage: "it",
    userId: user.id,
  });

  await createGoalPlan({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const [trip, everyday, work, fluent] = library.graph.skills.map((skill) => skill.skillId);
  return { goal, plan, skills: { everyday, fluent, trip, work } };
}

const WEEK = { dailyMinutes: 20, studyDays: [1, 2, 3, 4, 5] };

async function adviceEnd(goalId: string, aim?: "B1" | "C1"): Promise<string | null> {
  const result = await getPlanTimeAdvice({ goalId, input: { ...WEEK, aim } });
  return result.status === "ready" ? result.advice.endDate : null;
}

async function plannedSkills(planId: string): Promise<Set<string | null>> {
  const items = await prisma.planItem.findMany({ where: { planId } });
  return new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])));
}

describe("a language goal's aim", () => {
  it("plans only the situations up to the aim, and a higher aim brings the next ones in", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);

    const trip = await plannedSkills(plan.id);

    expect(trip).toContain(skills.trip);
    expect(trip).not.toContain(skills.work);
    expect(trip).not.toContain(skills.fluent);

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "B1", kind: "setAim" }] },
    });

    expect(result).toMatchObject({ change: { canUndo: true }, status: "applied" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { level: "none", targetScore: "B1" },
    });

    const everyday = await plannedSkills(plan.id);

    expect(everyday).toContain(skills.work);
    expect(everyday).not.toContain(skills.fluent);
  });

  it("aims a trip past a learner who studied it before, so the plan starts at their level", async () => {
    const { plan, skills } = await setup(
      { level: "intermediate", reason: "travel", targetScore: "A2" },
      NEW_PLAN,
    );

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).not.toContain(skills.trip);
    expect(planned).not.toContain(skills.everyday);
    expect(planned).not.toContain(skills.fluent);

    await expect(getGoalPlan(plan.goalId)).resolves.toMatchObject({
      plan: { languageAim: { aim: "B2", label: "B2" } },
    });
  });

  it("plans an aim set at the learner's level as the next one, as the plan reads it after", async () => {
    const { goal, plan, skills } = await setup(
      { level: "intermediate", targetScore: "B2" },
      NEW_PLAN,
    );

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "A2", kind: "setAim" }] },
    });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).not.toContain(skills.trip);

    await expect(getGoalPlan(goal.id)).resolves.toMatchObject({
      plan: { languageAim: { aim: "B2" } },
    });
  });

  it("starts a learner who knows a few things (the basics) at A1", async () => {
    const { plan, skills } = await setup({ level: "basic", targetScore: "B1" }, NEW_PLAN);

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.trip);
    expect(planned).toContain(skills.everyday);
  });

  it("puts the aim back when the learner undoes its change", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);

    const result = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "C1", kind: "setAim" }] },
    });

    const change = result.status === "applied" ? result.change : null;

    await decidePlanChange({
      changeId: change?.id ?? "",
      goalId: goal.id,
      input: { status: "undone" },
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { targetScore: "A2" },
    });

    await expect(plannedSkills(plan.id)).resolves.not.toContain(skills.fluent);
  });

  it("keeps planning past the aim in a plan laid out before aims stopped there, sizing a half band's hours", async () => {
    const { goal, plan, skills } = await setup({ level: "A2", targetScore: "B1+" }, OLDER_PLAN);

    await refreshGoalPlan({ goalId: goal.id, mode: "forced" });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).toContain(skills.fluent);
    expect(planned).not.toContain(skills.trip);
    expect(planned).not.toContain(skills.everyday);

    const saved = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const graph = saved.graph as { skills: { lessons: number; pastLevel?: true }[] };

    const pastLevel = graph.skills.map((skill) => skill.pastLevel ?? false);

    expect(graph.skills.map((skill) => skill.lessons)).toStrictEqual([4, 4, 2044, 4]);
    expect(pastLevel).toStrictEqual([true, true, false, false]);
  });

  it("stops an older plan at its aim once the learner moves the aim", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "C1" }, OLDER_PLAN);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "B1", kind: "setAim" }] },
    });

    await expect(plannedSkills(plan.id)).resolves.not.toContain(skills.fluent);
  });

  it("dates each aim on the time question as the time question dates it once that aim is picked", async () => {
    const { goal } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);
    await setUpPlanInSteps(goal.id);
    const [b1, c1] = await Promise.all([adviceEnd(goal.id, "B1"), adviceEnd(goal.id, "C1")]);

    expect(b1).not.toBeNull();
    expect(c1).not.toBe(b1);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "C1", kind: "setAim" }] },
    });

    await expect(adviceEnd(goal.id)).resolves.toBe(c1);

    await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ aim: "B1", kind: "setAim" }] },
    });

    await expect(adviceEnd(goal.id)).resolves.toBe(b1);
  });

  it("previews each aim's end as the plan ends once that aim is applied", async () => {
    const { goal } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);
    const input = { operations: [{ aim: "C1" as const, kind: "setAim" as const }] };
    const preview = await previewPlanChange({ goalId: goal.id, input });
    const end = preview.status === "ready" ? preview.preview.effect?.endDateAfter : undefined;

    expect(end).toStrictEqual(expect.any(String));

    await changeGoalPlan({ goalId: goal.id, input });
    const plan = await getGoalPlan(goal.id);

    expect(plan.status === "ready" ? plan.plan.estimate.endDate : null).toBe(end);
  });

  it.each([5])(
    "dates each aim the same way in Adjust's preview as on the time question, at %i min a day",
    async (dailyMinutes) => {
      const { goal } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);
      await prisma.goal.update({ data: { dailyMinutes }, where: { id: goal.id } });
      await setUpPlanInSteps(goal.id);

      const dates = await Promise.all(
        (["B1", "B2", "C1"] as const).map(async (aim) => {
          const [advice, preview] = await Promise.all([
            getPlanTimeAdvice({ goalId: goal.id, input: { aim } }),
            previewPlanChange({
              goalId: goal.id,
              input: { operations: [{ aim, kind: "setAim" }] },
            }),
          ]);

          return {
            advice: advice.status === "ready" ? advice.advice.endDate : undefined,
            preview: preview.status === "ready" ? preview.preview.finishDate : undefined,
          };
        }),
      );

      expect(dates.map(({ preview }) => preview)).toStrictEqual(dates.map(({ advice }) => advice));
    },
  );

  it("refuses an aim for a goal that isn't a language", async () => {
    const { goal } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);
    await prisma.goal.update({ data: { kind: "learn" }, where: { id: goal.id } });

    await expect(
      changeGoalPlan({ goalId: goal.id, input: { operations: [{ aim: "B1", kind: "setAim" }] } }),
    ).resolves.toStrictEqual({ error: "notLanguage", status: "invalid" });
  });
});
