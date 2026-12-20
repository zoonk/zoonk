import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockGuestSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { copyLinkedPlan } from "../plans/copy-linked-plan";
import { createGoalPath } from "../plans/create-goal-plan";
import { createPathGoals } from "./create-goals";
import { readGoalPreparation } from "./goal-preparation";

/** Each test its own words, since the tests of a file share one database. */
function exampleWords() {
  return `Understand quantum physics ${crypto.randomUUID()}`;
}

async function laidOutGoal({
  analyticsDisabled,
  words,
}: {
  analyticsDisabled: boolean;
  words: string;
}) {
  const owner = await userFixture();
  await prisma.user.update({ data: { analyticsDisabled }, where: { id: owner.id } });

  const library = await planLibraryFixture({ skills: [{ lessons: 2 }] });
  const { plan, goal } = await unplannedGoalFixture({ prompt: words, userId: owner.id });
  await createGoalPath({ goalId: goal.id, graph: library.graph });

  return { plan };
}

async function guestCreatesExample({
  fromTestLab,
  words,
}: {
  fromTestLab: boolean;
  words: string;
}) {
  const guest = await userFixture();
  await prisma.user.update({ data: { isAnonymous: true }, where: { id: guest.id } });
  mockGuestSession(guest.id);

  vi.mocked(headers).mockResolvedValue(
    new Headers(fromTestLab ? { "zoonk-automated-test": "firebase-test-lab" } : {}),
  );

  const created = await createPathGoals({
    goals: [{ kind: "learn", language: "en", prompt: words.toLowerCase(), title: words }],
    timeZone: "UTC",
  });

  const goalId = created.status === "created" ? created.goals[0]?.id : undefined;
  return prisma.goal.findUniqueOrThrow({ where: { id: goalId } });
}

describe("goals from a Firebase Test Lab robot", () => {
  beforeEach(() => {
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("copies the plan a non-learner already laid out for the same words, so nothing is researched or graphed again", async () => {
    const words = exampleWords();
    const { plan } = await laidOutGoal({ analyticsDisabled: true, words });

    const goal = await guestCreatesExample({ fromTestLab: true, words });

    expect(goal).toMatchObject({ planRevealedAt: null, sourcePlanId: plan.id });

    await expect(readGoalPreparation(goal.id)).resolves.toMatchObject({
      copiesPlan: true,
      needsResearch: false,
    });

    await copyLinkedPlan(goal.id);

    await expect(prisma.planItem.count({ where: { plan: { goalId: goal.id } } })).resolves.toBe(
      await prisma.planItem.count({ where: { planId: plan.id } }),
    );
  });

  it("builds a learner's goal as always, even when a plan for the same words is there to copy", async () => {
    const words = exampleWords();
    await laidOutGoal({ analyticsDisabled: true, words });

    const goal = await guestCreatesExample({ fromTestLab: false, words });

    expect(goal.sourcePlanId).toBeNull();
  });

  it("never copies a learner's plan for a robot", async () => {
    const words = exampleWords();
    await laidOutGoal({ analyticsDisabled: false, words });

    const goal = await guestCreatesExample({ fromTestLab: true, words });

    expect(goal.sourcePlanId).toBeNull();
  });
});
