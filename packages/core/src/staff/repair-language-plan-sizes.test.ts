import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { cliTokenFixture } from "../../../auth/src/_test-utils/cli-tokens";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createGoalPath } from "../plans/create-goal-plan";
import { parsePlanGraph } from "../plans/path/plan-state";
import { refreshGoalPath } from "../plans/refresh-goal-path";
import { repairLanguagePlanSizes } from "./repair-language-plan-sizes";

async function signInStaff(scopes: string[]) {
  const admin = await userFixture({ role: "admin" });

  const { accessToken } = await cliTokenFixture({
    scopes: [...scopes, "offline_access"],
    user: admin,
  });

  vi.mocked(headers).mockResolvedValue(new Headers({ authorization: `Bearer ${accessToken}` }));
}

async function repairAll(apply: boolean) {
  const stretched: string[] = [];
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairLanguagePlanSizes({ after, apply });

    if (page.status !== "ready") {
      throw new Error(`The repair refused the login: ${page.status}`);
    }

    stretched.push(...page.stretched.map((plan) => plan.planId));
    after = page.next ?? undefined;
  } while (after);

  return stretched;
}

async function savedGraph(planId: string) {
  const plan = await prisma.plan.findUniqueOrThrow({ where: { id: planId } });
  return parsePlanGraph(plan.graph);
}

/**
 * A language plan as the old sizing saved it: each situation stretched to its band's hours, and
 * the first one's chapter written past its graph's size to fill them.
 */
async function stretchedPlan() {
  const user = await userFixture();

  const library = await planLibraryFixture({
    skills: [
      { area: "Română", lessons: 14, level: "beginner", size: 10 },
      { area: "Română", lessons: 0, level: "beginner", size: 12 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { level: "none", targetScore: "A2" },
    kind: "language",
    settings: { startDate: "2020-09-28", stopsAtAim: true },
    targetLanguage: "ro",
    userId: user.id,
  });

  const runId = crypto.randomUUID();

  await prisma.languageSkillGraph.create({
    data: {
      generatedAt: new Date(),
      graph: library.graph,
      model: "test",
      promptKey: crypto.randomUUID(),
      promptVersion: "test",
      runId,
    },
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const saved = await savedGraph(plan.id);

  await prisma.plan.update({
    data: {
      graph: {
        ...saved,
        skills: saved.skills.map((skill, index) => ({ ...skill, lessons: [646, 779][index] })),
      },
      runId,
    },
    where: { id: plan.id },
  });

  await refreshGoalPath({ goalId: goal.id });

  return plan;
}

async function plannedLessons(planId: string) {
  const items = await prisma.planItem.findMany({ where: { kind: "lesson", planId } });
  return items.reduce((sum, item) => sum + (item.lessons ?? 1), 0);
}

describe(repairLanguagePlanSizes, () => {
  it("puts a stretched plan's situations back at their graph's sizes, lessons written past them included", async () => {
    const plan = await stretchedPlan();

    await expect(plannedLessons(plan.id)).resolves.toBe(1425);

    await signInStaff([STAFF_READ_SCOPE]);

    await expect(repairAll(false)).resolves.toContain(plan.id);
    await expect(plannedLessons(plan.id)).resolves.toBe(1425);

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    await repairAll(true);

    const repaired = await savedGraph(plan.id);

    expect(repaired.skills.map((skill) => skill.lessons)).toStrictEqual([10, 12]);
    await expect(plannedLessons(plan.id)).resolves.toBe(22);
    await expect(repairAll(false)).resolves.not.toContain(plan.id);
  });
});
