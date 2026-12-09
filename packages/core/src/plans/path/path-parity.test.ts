import { prisma } from "@zoonk/db";
import { writeSeedPersonaCopy } from "@zoonk/db/prisma/seed";
import { SEED_PERSONA_NAMES } from "@zoonk/db/prisma/seed/learners/seed-personas";
import { describe, expect, it } from "vitest";
import { loadPlanContext } from "../_utils/plan-context";
import { readReplanInputs } from "../_utils/replan-input";
import { buildPlan } from "../planner/build-plan";
import { getKeptBaseChoices, withBaseChoices } from "../planner/chosen-bases";
import { buildPlanQueue } from "../planner/plan-queue";
import { buildPath } from "./build-path";

const NOW = new Date("2026-10-16T11:13:38Z");

function lessonKeys(items: readonly { key: string; kind: string }[]) {
  return items.filter((item) => item.kind === "lesson").map((item) => item.key);
}

describe("the path and the undated planner over seeded goals", () => {
  it.each(SEED_PERSONA_NAMES)(
    "keeps %s's lessons and the teaching queue order",
    async (persona) => {
      const { goalId } = await writeSeedPersonaCopy(prisma, {
        copyKey: `path-parity-${persona}`,
        email: `path-parity-${persona}@zoonk.test`,
        persona,
      });

      const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
      const context = await loadPlanContext({ goal, now: NOW });

      if (!context) {
        throw new Error(`The seeded ${persona} goal has no plan.`);
      }

      const state = {
        ...context.state,
        goal: { ...context.state.goal, targetDate: null },
        settings: { ...context.state.settings, fullCourse: true },
      };

      const { input } = await readReplanInputs({ context, mode: "forced", now: NOW, state });
      const path = buildPath({ ...input, items: [] });
      const plan = buildPlan({ ...input, items: [] });

      const chosen = withBaseChoices({
        choices: getKeptBaseChoices(input),
        input: { ...input, items: [] },
      });

      const queue = buildPlanQueue(chosen);

      expect(lessonKeys(path.items).toSorted()).toStrictEqual(lessonKeys(plan.items).toSorted());
      expect(lessonKeys(path.items)).toStrictEqual(lessonKeys(queue.units));
    },
  );
});
