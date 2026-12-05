import { prisma } from "@zoonk/db";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { seenQuote } from "../../plans/_test-utils/seen-quote";
import {
  parsePlanChangePayload,
  toPlanChangePayload,
} from "../../plans/_utils/plan-change-payload";
import { changeGoalPlan } from "../../plans/change-goal-plan";
import { decidePlanChange } from "../../plans/decide-plan-change";
import { parsePlanGraph, parsePlanSettings } from "../../plans/planner/plan-state";
import { proposePlanChange } from "../../plans/propose-plan-change";
import { rebalancePlanAfterSession } from "../../preparation/rebalance-plan";
import { PLAN_SHOWN, shortPlanExamGoalFixture } from "../_test-utils/exam-test-goal";
import * as testSitting from "./_utils/test-sitting";
import { readFocusTestRecord } from "./focus-test-state";

async function setup(
  source: "focusTest" | "mock" = "focusTest",
  { summary = "saved" }: { summary?: "none" | "saved" } = {},
) {
  const fixture = await shortPlanExamGoalFixture({
    daysLeft: 60,
    goal: { ...PLAN_SHOWN, createdAt: new Date(Date.now() - 15 * MS_PER_DAY), timezone: "UTC" },
    lessons: 30,
  });

  const { goal, plan, user } = fixture;
  const areas = ["Direito"];

  const changed =
    source === "focusTest"
      ? await proposePlanChange({
          approval: "always",
          goalId: goal.id,
          operations: [{ areas, kind: "focusAreas" }],
          reason: "",
          source,
        })
      : null;

  if (changed?.status === "proposed") {
    await decidePlanChange({
      changeId: changed.changeId,
      goalId: goal.id,
      input: { quote: await seenQuote(changed.changeId), status: "applied" },
    });
  } else if (source === "mock") {
    // Mocks offered a focus before plans followed their misses: such a change is still saved.
    const accepted = await changeGoalPlan({
      goalId: goal.id,
      input: { operations: [{ areas, kind: "focusAreas" }] },
      trackAnalytics: false,
    });

    const changeId = accepted.status === "applied" ? accepted.change?.id : undefined;
    const saved = await prisma.planChange.findUniqueOrThrow({ where: { id: changeId } });

    await prisma.planChange.update({
      data: {
        payload: toPlanChangePayload({ ...parsePlanChangePayload(saved.payload), source: "mock" }),
      },
      where: { id: saved.id },
    });
  }

  await expect(
    prisma.plan
      .findUniqueOrThrow({ where: { id: plan.id } })
      .then((row) => parsePlanSettings(row.settings).focusAreas),
  ).resolves.toStrictEqual(areas);

  await prisma.planChange.updateMany({
    data: { createdAt: new Date(Date.now() - 8 * MS_PER_DAY) },
    where: { planId: plan.id },
  });

  const graph = parsePlanGraph(plan.graph);
  const items = await prisma.item.findMany({ where: { examBlueprintId: goal.examBlueprintId } });

  const right = items.find(
    (item) =>
      item.skillId &&
      item.skillId === graph.skills.find((skill) => skill.area === "Direito")?.skillId,
  )!;

  const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

  await attemptFixture({
    isCorrect: true,
    isPlacement: true,
    itemId: right.id,
    skillId: right.skillId,
    userId: user.id,
  });

  await Promise.all(
    Array.from({ length: 12 }, () =>
      attemptFixture({
        isCorrect: true,
        itemId: right.id,
        skillId: right.skillId,
        studySessionId: session.id,
        userId: user.id,
      }),
    ),
  );

  if (summary === "none") {
    await prisma.goal.update({ data: { details: PLAN_SHOWN.details }, where: { id: goal.id } });
  } else {
    await testSitting.saveTestSummary({ goalId: goal.id, userId: user.id });
  }

  return fixture;
}

async function proposals(planId: string) {
  return prisma.planChange.findMany({
    where: { payload: { equals: "focusTest", path: ["source"] }, planId, status: "proposed" },
  });
}

describe("weekly reviews of a system-owned focus", () => {
  it.each(["mock"] as const)(
    "rechecks an older learner's %s focus without a saved test record",
    async (source) => {
      const { goal, plan, user } = await setup(source, { summary: "none" });
      const before = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

      expect(readFocusTestRecord(before)).toBeNull();

      await rebalancePlanAfterSession({ goalId: goal.id, userId: user.id });

      await expect(proposals(plan.id)).resolves.toHaveLength(1);

      const after = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

      expect(readFocusTestRecord(after)).toMatchObject({ summary: { asked: 1 } });
    },
  );

  it.each(["focusTest"] as const)(
    "proposes from ordinary practice after accepting a %s focus",
    async (source) => {
      const { goal, plan, user } = await setup(source);
      await rebalancePlanAfterSession({ goalId: goal.id, userId: user.id });
      const waiting = await proposals(plan.id);

      expect(waiting).toHaveLength(1);

      expect(waiting[0]?.payload).toMatchObject({
        operations: [{ areas: ["Português", "Informática"], kind: "focusAreas" }],
        source: "focusTest",
      });
    },
  );
});
