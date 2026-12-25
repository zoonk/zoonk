import { db, foundRow } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createSetUpGoalPlan } from "../plans/_test-utils/set-up-plan";
import { askBuddy, lookUp } from "./_test-utils/ask-buddy";

const NOW = new Date("2020-09-28T12:00:00Z");

async function plannedLearner({
  active = true,
  rounds = ["Basics"],
}: { active?: boolean; rounds?: string[] } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds,
    skills: rounds.map((_, round) => ({ area: "Physics", lessons: 12, round })),
  });

  const { goal } = await unplannedGoalFixture({ timezone: "UTC", userId: user.id });

  await createSetUpGoalPlan({ goalId: goal.id, graph: library.graph });

  const plan = foundRow(
    await db.query.plans.findFirst({
      where: { goalId: goal.id },
      with: { items: { orderBy: { position: "asc" } } },
    }),
  );

  const open = active ? { goal } : await unplannedGoalFixture({ userId: user.id });

  await learningProfileFixture({ activeGoalId: open.goal.id, userId: user.id });

  return { goal, plan, user };
}

describe("the plan the buddy looks up", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    mockSession(null);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("lists every stage's challenge still ahead, linked whatever goal is open, and no other learner's", async () => {
    const [{ goal, plan, user }, other] = await Promise.all([
      plannedLearner({ active: false, rounds: ["Basics", "Projects"] }),
      plannedLearner(),
    ]);

    const bosses = plan.items.filter((item) => item.kind === "boss");

    expect(bosses).toHaveLength(2);

    mockSession(user.id);
    const asked = await askBuddy({ goalId: goal.id, question: "What's ahead?" });
    const found = await lookUp(asked, { what: "challenges" });

    expect(found).toStrictEqual({
      challenges: bosses.map((boss, index) => ({
        link: { kind: "challenge", planItemId: boss.id },
        stage: index + 1,
      })),
      done: { challenges: 0, mocks: 0 },
      status: "found",
      what: "challenges",
    });

    const otherBoss = other.plan.items.find((item) => item.kind === "boss");

    expect(JSON.stringify(found)).not.toContain(otherBoss?.id);
  });
});
