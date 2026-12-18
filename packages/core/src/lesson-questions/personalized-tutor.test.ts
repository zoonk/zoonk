import { randomUUID } from "node:crypto";
import { streamLessonQuestionAnswer } from "@zoonk/ai/tasks/lessons/lesson-question";
import { streamGoalTutorAnswer } from "@zoonk/ai/tasks/tutor/goal-tutor";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { describe, expect, it, vi } from "vitest";
import { buddyTarget } from "./_test-utils/buddy-target";
import { createLessonQuestionFixture } from "./_test-utils/create-question";
import { claimLessonQuestionAnswer } from "./answer-lifecycle";
import { createLessonQuestion } from "./create-lesson-question";
import { startTutorAnswer } from "./tutor-answer";

vi.mock("@zoonk/ai/tasks/lessons/lesson-question", async (original) => ({
  ...(await original<object>()),
  streamLessonQuestionAnswer: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/tutor/goal-tutor", async (original) => ({
  ...(await original<object>()),
  streamGoalTutorAnswer: vi.fn(),
}));

async function questionWithNeeds(task: "goal" | "lesson") {
  const fixture = await createLessonQuestionFixture();

  const [, other] = await Promise.all([
    learningProfileFixture({
      addressForm: "masculine",
      memoryEnabled: false,
      userId: fixture.user.id,
    }),
    goalFixture({ userId: fixture.user.id }),
  ]);

  await prisma.learnerSaying.createMany({
    data: [
      { source: "onboarding", text: "Explain things step by step.", userId: fixture.user.id },
      { goalId: other.id, source: "buddy", text: "Use chess examples.", userId: fixture.user.id },
      {
        removedAt: new Date(),
        source: "settings",
        text: "Keep answers short.",
        userId: fixture.user.id,
      },
    ],
  });

  await prisma.learnerCondition.createMany({
    data: [
      { condition: "dyscalculia", userId: fixture.user.id },
      { condition: "motor", userId: fixture.user.id },
      { condition: "other", note: "I need time to read", userId: fixture.user.id },
    ],
  });

  if (task === "lesson") {
    return fixture;
  }

  const goal = await goalFixture({ userId: fixture.user.id });
  await planFixture({ goalId: goal.id, graph: { skills: [] } });

  const created = await createLessonQuestion({
    input: { context: { kind: "plan" }, question: "What comes next?", requestId: randomUUID() },
    target: buddyTarget(goal.id),
  });

  if (created.status !== "created") {
    throw new Error(`Expected a created question, got ${created.status}`);
  }

  return { ...fixture, question: created.question };
}

describe("personal tutor inputs", () => {
  it.each(["goal", "lesson"] as const)(
    "passes sayings, consented conditions and the address form to the %s task with memory off",
    async (task) => {
      const { question } = await questionWithNeeds(task);
      const claimed = await claimLessonQuestionAnswer({ questionId: question.id });

      if (claimed.status !== "ready") {
        throw new Error(`Expected a ready claim, got ${claimed.status}`);
      }

      startTutorAnswer(claimed.claim);
      const generate = task === "goal" ? streamGoalTutorAnswer : streamLessonQuestionAnswer;

      expect(generate).toHaveBeenCalledWith(
        expect.objectContaining({
          addressForm: "masculine",
          learnerMemory: [],
          learnerNeeds: {
            note: "I need time to read",
            sayings: ["Explain things step by step."],
            variants: ["dyscalculia", "other"],
          },
        }),
      );
    },
  );

  it("follows the sayings of the goal the question was asked in, not the goal open now", async () => {
    const { question, user } = await questionWithNeeds("goal");

    const { goalId } = await prisma.lessonQuestion.findUniqueOrThrow({
      where: { id: question.id },
    });

    const open = await goalFixture({ userId: user.id });

    await Promise.all([
      learningProfileFixture({ activeGoalId: open.id, userId: user.id }),
      prisma.learnerSaying.createMany({
        data: [
          { goalId, source: "buddy", text: "Use cooking examples.", userId: user.id },
          { goalId: open.id, source: "buddy", text: "Use football examples.", userId: user.id },
        ],
      }),
    ]);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      claim: {
        learnerNeeds: { sayings: ["Explain things step by step.", "Use cooking examples."] },
      },
    });
  });

  it("reads background, context and sensitive support notes for a private answer", async () => {
    const { question, user } = await createLessonQuestionFixture();

    const facts = await Promise.all([
      memoryFactFixture({
        category: "background",
        statement: "Studied journalism",
        userId: user.id,
      }),
      memoryFactFixture({ category: "context", statement: "Watches Star Trek", userId: user.id }),
      memoryFactFixture({
        category: "learning",
        sensitive: true,
        sourceRef: { id: "learningSupport", kind: "profile" },
        statement: "I need time to read",
        userId: user.id,
      }),
    ]);

    await expect(claimLessonQuestionAnswer({ questionId: question.id })).resolves.toMatchObject({
      claim: { learnerMemory: expect.arrayContaining(facts.map(({ statement }) => statement)) },
    });

    const used = await prisma.memoryFact.findMany({
      where: { lastUsedAt: { not: null }, userId: user.id },
    });

    expect(used).toHaveLength(3);
  });
});
