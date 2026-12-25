import { STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE } from "@zoonk/auth/cli-login-contract";
import { db, eq, foundRow, tables } from "@zoonk/db";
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
  const unverified: string[] = [];
  let after: string | undefined;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each page starts after the one before.
    const page = await repairLanguagePlanSizes({ after, apply });

    if (page.status !== "ready") {
      throw new Error(`The repair refused the login: ${page.status}`);
    }

    stretched.push(...page.stretched.map((plan) => plan.planId));
    unverified.push(...page.unverified);
    after = page.next ?? undefined;
  } while (after);

  return { stretched, unverified };
}

async function savedGraph(planId: string) {
  const plan = foundRow(await db.query.plans.findFirst({ where: { id: planId } }));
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

  const kept = foundRow(
    await db
      .insert(tables.languageSkillGraphs)
      .values({
        generatedAt: new Date(),
        graph: library.graph,
        model: "test",
        promptKey: crypto.randomUUID(),
        promptVersion: "test",
        runId,
      })
      .returning(),
  );

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  const saved = await savedGraph(plan.id);

  await db
    .update(tables.plans)
    .set({
      graph: {
        ...saved,
        skills: saved.skills.map((skill, index) => ({ ...skill, lessons: [646, 779][index] })),
      },
      runId,
    })
    .where(eq(tables.plans.id, plan.id));

  await refreshGoalPath({ goalId: goal.id });

  return { graphId: kept.id, plan };
}

async function plannedLessons(planId: string) {
  const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId } });
  return items.reduce((sum, item) => sum + (item.lessons ?? 1), 0);
}

describe(repairLanguagePlanSizes, () => {
  it("puts a stretched plan's situations back at their graph's sizes, lessons written past them included", async () => {
    const { plan } = await stretchedPlan();

    await expect(plannedLessons(plan.id)).resolves.toBe(1425);

    await signInStaff([STAFF_READ_SCOPE]);

    const preview = await repairAll(false);

    expect(preview.stretched).toContain(plan.id);
    await expect(plannedLessons(plan.id)).resolves.toBe(1425);

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);
    await repairAll(true);

    const repaired = await savedGraph(plan.id);

    expect(repaired.skills.map((skill) => skill.lessons)).toStrictEqual([10, 12]);
    await expect(plannedLessons(plan.id)).resolves.toBe(22);

    const after = await repairAll(false);

    expect(after.stretched).not.toContain(plan.id);
  });

  it("lays out again a plan without an aim whose path holds more lessons than its graph gives", async () => {
    const user = await userFixture();

    const library = await planLibraryFixture({
      skills: [{ area: "Română", lessons: 14, level: "beginner", size: 14 }],
    });

    const { goal, plan } = await unplannedGoalFixture({
      details: { level: "none" },
      kind: "language",
      targetLanguage: "ro",
      userId: user.id,
    });

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const saved = await savedGraph(plan.id);

    await db
      .update(tables.plans)
      .set({
        graph: { ...saved, skills: saved.skills.map((skill) => ({ ...skill, lessons: 10 })) },
      })
      .where(eq(tables.plans.id, plan.id));

    await expect(plannedLessons(plan.id)).resolves.toBe(14);

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    const repaired = await repairAll(true);

    expect(repaired.stretched).not.toContain(plan.id);
    expect(repaired.unverified).not.toContain(plan.id);
    await expect(plannedLessons(plan.id)).resolves.toBe(10);
  });

  it("sizes a plan whose skill graph another goal's run replaced from the graph staff name", async () => {
    const { graphId, plan } = await stretchedPlan();

    await db
      .update(tables.languageSkillGraphs)
      .set({ runId: crypto.randomUUID() })
      .where(eq(tables.languageSkillGraphs.id, graphId));

    await signInStaff([STAFF_READ_SCOPE, STAFF_REPAIR_SCOPE]);

    const preview = await repairAll(false);

    expect(preview.unverified).toContain(plan.id);

    const unrelated = foundRow(
      await db
        .insert(tables.languageSkillGraphs)
        .values({
          generatedAt: new Date(),
          graph: { skills: [] },
          model: "test",
          promptKey: crypto.randomUUID(),
          promptVersion: "test",
          runId: crypto.randomUUID(),
        })
        .returning(),
    );

    const mismatched = await repairLanguagePlanSizes({
      apply: true,
      plan: { graphId: unrelated.id, id: plan.id },
    });

    expect(mismatched).toMatchObject({ stretched: [], unverified: [plan.id] });

    await repairLanguagePlanSizes({ apply: true, plan: { graphId, id: plan.id } });

    const repaired = await savedGraph(plan.id);

    expect(repaired.skills.map((skill) => skill.lessons)).toStrictEqual([10, 12]);
    await expect(plannedLessons(plan.id)).resolves.toBe(22);
  });
});
