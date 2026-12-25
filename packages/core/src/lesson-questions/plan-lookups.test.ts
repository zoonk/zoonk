import { randomUUID } from "node:crypto";
import { type GoalTutorLookUpRequest } from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { db, foundRow } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { planLibraryFixture, unplannedGoalFixture } from "../plans/_test-utils/plan-library";
import { createSetUpGoalPlan } from "../plans/_test-utils/set-up-plan";
import { buddyTarget } from "./_test-utils/buddy-target";
import { claimLessonQuestionAnswer } from "./answer-lifecycle";
import { createLessonQuestion } from "./create-lesson-question";
import { lookUpTutorData } from "./look-up-tutor-data";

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

async function answering({ goalId, userId }: { goalId: string; userId: string }) {
  mockSession(userId);

  const created = await createLessonQuestion({
    input: { context: { kind: "plan" }, question: "What's ahead?", requestId: randomUUID() },
    target: buddyTarget(goalId),
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, received ${created.status}`);
  }

  const claimed = await claimLessonQuestionAnswer({ questionId: created.question.id });

  if (claimed.status !== "ready") {
    throw new Error(`Expected a claimed answer, received ${claimed.status}`);
  }

  return { questionId: created.question.id, revision: claimed.claim.revision };
}

function lookUp(
  asked: { questionId: string; revision: number },
  request: Partial<GoalTutorLookUpRequest> & Pick<GoalTutorLookUpRequest, "what">,
) {
  return lookUpTutorData({ area: null, query: null, ...asked, ...request });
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

    const found = await lookUp(await answering({ goalId: goal.id, userId: user.id }), {
      what: "challenges",
    });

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
