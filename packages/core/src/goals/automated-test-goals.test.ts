import { countRows, found, prisma } from "@zoonk/db";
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
  const words = `Understand quantum physics ${crypto.randomUUID()}`;
  return { title: words, words };
}

async function laidOutGoal({
  analyticsDisabled,
  title,
  words,
}: {
  analyticsDisabled: boolean;
  title: string;
  words: string;
}) {
  const owner = await userFixture();
  await found(prisma.orm.public.User.where({ id: owner.id }).updateAll({ analyticsDisabled }));

  const library = await planLibraryFixture({ skills: [{ lessons: 2 }] });

  const { plan, goal } = await unplannedGoalFixture({
    prompt: words,
    title: title.toLowerCase(),
    userId: owner.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });

  return { plan };
}

async function guestCreatesExample({
  fromTestLab,
  title,
  words,
}: {
  fromTestLab: boolean;
  title: string;
  words: string;
}) {
  const guest = await userFixture();
  await found(prisma.orm.public.User.where({ id: guest.id }).updateAll({ isAnonymous: true }));
  mockGuestSession(guest.id);

  vi.mocked(headers).mockResolvedValue(
    new Headers(fromTestLab ? { "zoonk-automated-test": "firebase-test-lab" } : {}),
  );

  const created = await createPathGoals({
    goals: [{ kind: "learn", language: "en", prompt: words.toLowerCase(), title }],
    timeZone: "UTC",
  });

  const goalId = created.status === "created" ? created.goals[0]?.id : undefined;
  return prisma.orm.public.Goal.where({ id: goalId! }).firstOrThrow();
}

describe("goals from a Firebase Test Lab robot", () => {
  beforeEach(() => {
    vi.mocked(headers).mockResolvedValue(new Headers());
  });

  it("copies the plan a non-learner already laid out for the same words, so nothing is researched or graphed again", async () => {
    const example = exampleWords();
    const { plan } = await laidOutGoal({ analyticsDisabled: true, ...example });

    const goal = await guestCreatesExample({ fromTestLab: true, ...example });

    expect(goal).toMatchObject({ planRevealedAt: null, sourcePlanId: plan.id });

    await expect(readGoalPreparation(goal.id)).resolves.toMatchObject({
      copiesPlan: true,
      needsResearch: false,
    });

    await copyLinkedPlan(goal.id);

    await expect(
      countRows(
        prisma.orm.public.PlanItem.where((row) =>
          row.plan.some((entry) => entry.goalId.eq(goal.id)),
        ),
      ),
    ).resolves.toBe(await countRows(prisma.orm.public.PlanItem.where({ planId: plan.id })));
  });

  it("builds a learner's goal as always, even when a plan for the same words is there to copy", async () => {
    const example = exampleWords();
    await laidOutGoal({ analyticsDisabled: true, ...example });

    const goal = await guestCreatesExample({ fromTestLab: false, ...example });

    expect(goal.sourcePlanId).toBeNull();
  });

  it("never copies a learner's plan for a robot", async () => {
    const example = exampleWords();
    await laidOutGoal({ analyticsDisabled: false, ...example });

    const goal = await guestCreatesExample({ fromTestLab: true, ...example });

    expect(goal.sourcePlanId).toBeNull();
  });

  it("copies each goal of one message from the plan with its own title, since they share the message's words", async () => {
    const { words } = exampleWords();
    await laidOutGoal({ analyticsDisabled: true, title: "Chemistry", words });
    const { plan } = await laidOutGoal({ analyticsDisabled: true, title: "Physics", words });
    await laidOutGoal({ analyticsDisabled: true, title: "Biology", words });

    const goal = await guestCreatesExample({ fromTestLab: true, title: "Physics", words });

    expect(goal.sourcePlanId).toBe(plan.id);
  });
});
