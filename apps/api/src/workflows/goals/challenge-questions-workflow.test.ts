import { generateItems } from "@zoonk/ai/tasks/items/generate-items";
import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { db, eq, tables } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { streamedSteps } from "../_test-utils/parse-stream-events";
import { challengeQuestionsWorkflow } from "./challenge-questions-workflow";

function writtenItem(sides: [number, number]) {
  const [width, height] = sides;

  return {
    context: null,
    difficulty: "easy" as const,
    fixedOrder: false,
    format: "multipleChoice" as const,
    image: null,
    options: [
      {
        isCorrect: true,
        misconception: null,
        reason: "Area is length times width.",
        text: String(width * height),
      },
      {
        isCorrect: false,
        misconception: "Adds the sides instead of multiplying",
        reason: "Adding the sides doesn't give the area.",
        text: String(width + height),
      },
    ],
    question: `A rectangle is ${width} by ${height}. What is its area?`,
    visual: null,
  };
}

async function challengeSkills() {
  const user = await userFixture();

  const [goal, empty, held] = await Promise.all([
    goalFixture({ userId: user.id }),
    skillFixture({ name: "Rectangle area" }),
    skillFixture({ name: "Triangle area" }),
  ]);

  await Promise.all([
    itemFixture({ content: choiceItemContent(), skillId: held.id }),
    itemFixture({ content: choiceItemContent(), skillId: held.id }),
  ]);

  return { empty, goal, held };
}

describe(challengeQuestionsWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generatePlacementItems).mockReset();
  });

  it("asks an exam learner its exam's kind of question, short enough for a Review", async () => {
    const [user, blueprint, skill] = await Promise.all([
      userFixture(),
      examBlueprintFixture(),
      skillFixture({ name: "Rectangle area" }),
    ]);

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    vi.mocked(generateItems).mockResolvedValue(
      taskResult({ items: [writtenItem([3, 4]), writtenItem([5, 6])], requests: [] }),
    );

    await expect(
      challengeQuestionsWorkflow({
        goalId: goal.id,
        key: "exam-review",
        later: true,
        quickFormat: "multipleChoice",
        writes: [{ questionsPerSkill: 2, skillIds: [skill.id], target: 2 }],
      }),
    ).resolves.toStrictEqual({ status: "written" });

    expect(generateItems).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ count: 2, purpose: "review", serviceTier: "flex" }),
    );

    expect(generatePlacementItems).not.toHaveBeenCalled();

    await expect(db.query.items.findMany({ where: { skillId: skill.id } })).resolves.toMatchObject([
      { examBlueprintId: blueprint.id, mockOnly: false },
      { examBlueprintId: blueprint.id, mockOnly: false },
    ]);
  });

  it("writes what a skill lacks, skipping one that holds its share by now, in the background", async () => {
    const { empty, goal, held } = await challengeSkills();

    vi.mocked(generatePlacementItems).mockResolvedValue(
      taskResult({
        skills: [{ quick: [writtenItem([3, 4]), writtenItem([5, 6])], requests: [], taps: [] }],
      }),
    );

    await expect(
      challengeQuestionsWorkflow({
        goalId: goal.id,
        key: "phase-skills",
        later: true,
        quickFormat: "multipleChoice",
        writes: [{ questionsPerSkill: 2, skillIds: [empty.id, held.id], target: 2 }],
      }),
    ).resolves.toStrictEqual({ status: "written" });

    expect(generatePlacementItems).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        quickFormat: "multipleChoice",
        serviceTier: "flex",
        skills: [expect.objectContaining({ name: "Rectangle area", quickCount: 2, tapCount: 0 })],
      }),
    );

    await expect(db.$count(tables.items, eq(tables.items.skillId, empty.id))).resolves.toBe(2);

    expect(streamedSteps()).toStrictEqual([
      "writeChallengeQuestions:started",
      "challengeQuestionsReady:completed",
    ]);
  });

  it("fails, on its stream and as a run, when no question could be written", async () => {
    const { empty, goal } = await challengeSkills();
    vi.mocked(generatePlacementItems).mockRejectedValue(new Error("Provider unavailable"));

    await expect(
      challengeQuestionsWorkflow({
        goalId: goal.id,
        key: "phase-skills",
        later: false,
        quickFormat: "multipleChoice",
        writes: [{ questionsPerSkill: 3, skillIds: [empty.id], target: 3 }],
      }),
    ).rejects.toThrow(StreamedRunFailureError);

    expect(streamedSteps()).toStrictEqual([
      "writeChallengeQuestions:started",
      "workflowError:error",
    ]);
  });
});
