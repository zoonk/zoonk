import { Sql, executeSql, prisma, sql } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import * as logger from "@zoonk/utils/logger";
import { describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { getWorld } from "workflow/runtime";
import { examNoticePlansWorkflow } from "./exam-notice-plans-workflow";

describe(examNoticePlansWorkflow, () => {
  it("retries a failed goal, logs its failure and repairs the next goal", async () => {
    const [blueprint, firstUser, secondUser, official, outside] = await Promise.all([
      examBlueprintFixture({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation: { passage: "", sourceId: "notice" },
              name: "Finance",
              questions: 1,
              topics: ["Budgets"],
              weight: 1,
            },
          ],
        },
      }),
      userFixture(),
      userFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const goals = await Promise.all(
      [firstUser, secondUser].map(({ id }) =>
        goalFixture({ examBlueprintId: blueprint.id, kind: "exam", userId: id }),
      ),
    );

    const [first, second] = goals.toSorted((a, b) => a.id.localeCompare(b.id));
    const [required, beyond] = plannedSkills([official, outside]);
    const kept = { ...required, area: "Finance", skillId: official.id, topics: ["Budgets"] };

    const graph = {
      skills: [kept, { ...beyond, area: "Strategy", skillId: outside.id, topics: [] }],
    };

    const [blocked, later] = await Promise.all([
      planFixture({ goalId: first!.id, graph }),
      planFixture({ goalId: second!.id, graph }),
    ]);

    // A constraint on one fixture gives the real Workflow runtime a persistent write failure.
    // PostgreSQL takes no parameters in a constraint, so the fixture's values are its text.
    await executeSql(
      new Sql(
        [
          `ALTER TABLE plans ADD CONSTRAINT blocked_notice_repair CHECK (id <> '${blocked.id}' OR input_version <= ${blocked.inputVersion}) NOT VALID`,
        ],
        [],
      ),
    );

    const reports = vi.spyOn(logger, "reportFailure");

    try {
      const run = await start(examNoticePlansWorkflow, [{ examBlueprintId: blueprint.id }]);

      await expect(run.returnValue).resolves.toBeUndefined();

      await expect(
        prisma.orm.public.Plan.where({ id: blocked.id }).firstOrThrow(),
      ).resolves.toMatchObject({ graph });

      await expect(
        prisma.orm.public.Plan.where({ id: later.id }).firstOrThrow(),
      ).resolves.toMatchObject({ graph: { skills: [kept] } });

      expect(reports).toHaveBeenCalledWith(
        "Repairing a goal's plan from its notice failed",
        expect.objectContaining({ details: { examBlueprintId: blueprint.id, goalId: first!.id } }),
      );

      const world = await getWorld();

      const steps = await world.steps.list({
        pagination: { limit: 100 },
        resolveData: "none",
        runId: run.runId,
      });

      expect(steps.data).toContainEqual(
        expect.objectContaining({
          attempt: 4,
          status: "failed",
          stepName: expect.stringContaining("repairNoticePlanStep"),
        }),
      );
    } finally {
      reports.mockRestore();
      await executeSql(sql`ALTER TABLE plans DROP CONSTRAINT blocked_notice_repair`);
    }
  });

  it("drops the skills an approved graph correction removed from every active plan", async () => {
    const [blueprint, user, budgets, taxes] = await Promise.all([
      examBlueprintFixture({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation: { passage: "", sourceId: "notice" },
              name: "Finance",
              questions: 1,
              topics: ["Budgets", "Taxes"],
              weight: 1,
            },
          ],
        },
      }),
      userFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    const [first, second] = plannedSkills([budgets, taxes]);
    const kept = { ...first, area: "Finance", skillId: budgets.id, topics: ["Budgets"] };

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: [kept, { ...second, area: "Finance", skillId: taxes.id, topics: ["Taxes"] }],
      },
    });

    const run = await start(examNoticePlansWorkflow, [
      { droppedSkillIds: [taxes.id], examBlueprintId: blueprint.id },
    ]);

    await expect(run.returnValue).resolves.toBeUndefined();

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ graph: { skills: [kept] } });
  });
});
