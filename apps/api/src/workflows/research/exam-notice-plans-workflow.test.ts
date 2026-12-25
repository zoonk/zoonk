import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  goalFixture,
  planFixture,
  planItemFixture,
  plannedSkills,
} from "@zoonk/testing/fixtures/goals";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseRows } from "@zoonk/testing/statement-counter";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { examNoticePlansWorkflow } from "./exam-notice-plans-workflow";

describe(examNoticePlansWorkflow, () => {
  it("prunes an old shared exam graph and its active plans, then offers the extra the graph gains", async () => {
    const [blueprint, user, required, outside] = await Promise.all([
      examBlueprintFixture({
        structure: {
          formats: [],
          mock: null,
          rules: [],
          subjects: [
            {
              citation: { passage: "", sourceId: "notice" },
              name: "Public finance",
              questions: 1,
              topics: ["Budgets"],
              weight: 1,
            },
          ],
        },
      }),
      userFixture(),
      skillFixture({ name: "Read a budget" }),
      skillFixture({ name: "Choose when to leave an answer blank" }),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: new Date(Date.now() + 30 * MS_PER_DAY),
      userId: user.id,
    });

    const [official, strategy] = plannedSkills([required, outside]);

    const finance = {
      ...official,
      area: "Public finance",
      skillId: required.id,
      topics: ["Budgets"],
    };

    const extra = { ...strategy, area: "Strategy", skillId: outside.id, topics: [] };

    const graph = { skills: [finance, extra] };

    const [plan, shared] = await Promise.all([
      planFixture({ goalId: goal.id, graph }),
      db
        .insert(tables.examSkillGraphs)
        .values({
          examBlueprintId: blueprint.id,
          generatedAt: new Date(),
          graph,
          language: blueprint.language,
          model: "test",
          promptVersion: "test",
          runId: "test",
        })
        .returning()
        .then(foundRow),
    ]);

    await examNoticePlansWorkflow({ examBlueprintId: blueprint.id });

    await planItemFixture({ planId: plan.id, skillId: required.id });

    const itemReads = await countDatabaseRows(
      () => examNoticePlansWorkflow({ examBlueprintId: blueprint.id }),
      '"plan_items"',
    );

    expect.soft(itemReads.rows).toBe(0);

    const [updated, reused, changes] = await Promise.all([
      db.query.plans.findFirst({ where: { id: plan.id } }).then(foundRow),
      db.query.examSkillGraphs.findFirst({ where: { id: shared.id } }).then(foundRow),
      db.query.planChanges.findMany({ where: { kind: "noticeChanged", planId: plan.id } }),
    ]);

    const skills = [{ skillId: required.id, topics: ["Budgets"] }];

    expect(updated.graph).toMatchObject({ skills });
    expect(reused.graph).toMatchObject({ skills });

    expect(changes).toMatchObject([
      { payload: { pathEffect: { topics: expect.arrayContaining(["Strategy"]) } } },
    ]);

    const extraSkills = [extra];

    await db
      .update(tables.examSkillGraphs)
      .set({ graph: { extraSkills, skills: [finance] } })
      .where(eq(tables.examSkillGraphs.id, shared.id));

    await examNoticePlansWorkflow({ examBlueprintId: blueprint.id });

    const offered = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(offered.graph).toMatchObject({ extraSkills, skills });
  });
});
