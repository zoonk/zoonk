import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";

const NOW = new Date("2020-09-28T12:00:00Z");

/** Each later skill builds on the one before it in the area before, as a capstone does. */
async function setup({ targetDate }: { targetDate: string }) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    chapterPerSkill: true,
    phases: ["Basics", "Methods", "Capstone"],
    skills: [
      { area: "Basics", lessons: 12 },
      { area: "Basics", lessons: 12 },
      { area: "Methods", builds: 0, lessons: 12, phase: 1 },
      { area: "Methods", builds: 1, lessons: 12, phase: 1 },
      { area: "Capstone", builds: 2, lessons: 12, phase: 2 },
      { area: "Capstone", builds: 3, lessons: 12, phase: 2 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    kind: "learn",
    settings: { startDate: "2020-09-28" },
    targetDate: new Date(`${targetDate}T00:00:00Z`),
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const capstone = new Set(library.skills.slice(4).map((skill) => skill.id));

  const countCapstone = () =>
    prisma.planItem.count({
      where: { kind: "lesson", planId: plan.id, skillId: { in: [...capstone] }, status: "todo" },
    });

  return { capstone, countCapstone, goal };
}

describe("focusing on a later area of a plan short on time", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("brings it in, studying what it builds on first", async () => {
    const { countCapstone, goal } = await setup({ targetDate: "2020-10-08" });

    await expect(countCapstone()).resolves.toBe(0);

    const result = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ areas: ["Capstone"], kind: "focusAreas" }] },
    });

    expect(result).toMatchObject({
      change: {
        effect: {
          areaStarts: [{ area: "Capstone", before: null }],
          phaseEnds: expect.arrayContaining([expect.objectContaining({ name: "Methods" })]),
        },
      },
      status: "applied",
    });

    await expect(countCapstone()).resolves.toBeGreaterThan(0);
  });
});
