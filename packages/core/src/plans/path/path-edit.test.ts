import { prisma } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { session as sessionBoundary } from "../../_test-utils/test-boundaries";
import { seedPersonaCopy } from "../../seed/seed";
import { getSkillArea } from "../planner/graph-areas";
import { parsePlanGraph } from "../planner/plan-state";
import { decidePathChange } from "./decide-path-change";
import { changeGoalPath, previewPathChange } from "./edit-path";

describe("path content changes", () => {
  it("previews lesson counts without a write, saves a content choice, and undoes it to a path", async () => {
    const { goalId, userId } = await seedPersonaCopy({
      copyKey: "edit-path",
      email: "edit-path@zoonk.test",
      persona: "stocks",
    });

    sessionBoundary.getSession.mockResolvedValue({ user: { id: userId } });

    const plan = await prisma.plan.findUniqueOrThrow({ where: { goalId } });
    const graph = parsePlanGraph(plan.graph);
    const skill = graph.skills.at(-1);

    if (!skill) {
      throw new Error("The persona has no topic to adjust.");
    }

    const area = getSkillArea({ graph, skill });
    const input = { operations: [{ areas: [area], kind: "focusAreas" as const }] };

    const quote = await countDatabaseStatements(() => previewPathChange({ goalId, input }));

    expect(quote.writes).toBe(0);

    expect(quote.result).toMatchObject({
      preview: { effect: { lessonsAdded: 0, topics: [] } },
      status: "ready",
    });

    const changed = await changeGoalPath({ goalId, input });

    if (changed.status !== "applied") {
      throw new Error(`The path content edit answered ${changed.status}.`);
    }

    const undo = await decidePathChange({
      changeId: changed.changeId,
      decision: { status: "undone" },
      goalId,
    });

    expect(undo).toMatchObject({ change: { status: "undone" }, status: "updated" });

    const restored = await prisma.plan.findUniqueOrThrow({
      include: { items: true },
      where: { goalId },
    });

    expect(restored.inputsKey).toMatch(/^path:/u);
    expect(restored.settings).toMatchObject({ focusAreas: [] });
    expect(restored.items.every((item) => item.scheduledFor === null)).toBe(true);

    await expect(
      changeGoalPath({
        goalId,
        input: { operations: [{ kind: "setTargetDate", targetDate: "2030-01-01" }] },
      }),
    ).resolves.toStrictEqual({ error: "retiredOperation", status: "invalid" });
  });
});
