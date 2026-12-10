import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { getChapterTestOut } from "@zoonk/core/learner/test-out/get-chapter-test-out";
import { submitChapterTestOut } from "@zoonk/core/learner/test-out/submit-chapter-test-out";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { learnerGoalFixture } from "../../../../../packages/core/src/learner/_test-utils/learner-goal";
import { lowGuessTapItems } from "../../../../../packages/core/src/learner/_test-utils/placement-tap-items";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { taskResult } from "../_test-utils/recorded-outputs";
import { testOutQuestionsWorkflow } from "./test-out-questions-workflow";

vi.mock("@zoonk/core/users/get-session", () => ({ getSession: vi.fn() }));

const writtenItem = {
  context: null,
  difficulty: "easy" as const,
  fixedOrder: false,
  format: "multipleChoice" as const,
  image: null,
  options: [
    { isCorrect: true, misconception: null, reason: "Area is length times width.", text: "12" },
    {
      isCorrect: false,
      misconception: "Adds the sides instead of multiplying",
      reason: "Adding gives the perimeter's half, not the area.",
      text: "7",
    },
    {
      isCorrect: false,
      misconception: "Adds all four sides",
      reason: "That's the perimeter, the distance around it.",
      text: "14",
    },
  ],
  question: "A rectangle is 3 by 4. What is its area?",
  visual: null,
};

function streamedSteps() {
  return getStreamedEvents().map((event) => `${String(event.step)}:${String(event.status)}`);
}

/** A chapter of two skills: one with its quick question, one with none, neither with taps. */
async function chapterNeedingQuestions() {
  const user = await userFixture();

  const { chapters, goal, skills } = await learnerGoalFixture({
    itemsPerSkill: 1,
    phases: [2],
    userId: user.id,
  });

  const [withoutItems] = skills;

  if (!withoutItems) {
    throw new Error("Expected the chapter's skills");
  }

  await prisma.item.deleteMany({ where: { skillId: withoutItems.id } });
  mockSession(user.id);

  return { path: { chapterId: chapters[0]?.id ?? "", goalId: goal.id }, withoutItems };
}

async function neededSkills(path: { chapterId: string; goalId: string }) {
  const result = await getChapterTestOut(path);
  return result.status === "ready" ? result.testOut.needsItems : [];
}

function orderTaps(count: number) {
  return Array.from({ length: count }, (_, index) => ({
    difficulty: "medium" as const,
    format: "order" as const,
    question: `Order the steps for example ${index + 1}.`,
    reason: "Each step builds on the previous one.",
    steps: ["First", "Second", "Third", "Fourth"],
  }));
}

describe(testOutQuestionsWorkflow, () => {
  beforeEach(() => {
    vi.mocked(generatePlacementItems).mockReset();
  });

  it("writes multiple-choice questions for the skills without one and tap questions for both, saying so on its stream", async () => {
    const { path, withoutItems } = await chapterNeedingQuestions();

    vi.mocked(generatePlacementItems).mockImplementation(async (params) =>
      taskResult({
        skills: params.skills.map((skill) => ({
          quick: skill.quickCount > 0 ? [writtenItem] : [],
          requests: [],
          taps: orderTaps(skill.tapCount),
        })),
      }),
    );

    await expect(
      testOutQuestionsWorkflow({ ...path, skillIds: await neededSkills(path) }),
    ).resolves.toStrictEqual({ status: "written" });

    const batches = vi
      .mocked(generatePlacementItems)
      .mock.calls.map(([params]) =>
        params.skills.map((skill) => [skill.name, skill.quickCount, skill.tapCount]),
      );

    expect(batches).toHaveLength(3);

    expect(batches).toStrictEqual(
      expect.arrayContaining([[["Skill 1", 1, 0]], [["Skill 1", 0, 3]], [["Skill 2", 0, 3]]]),
    );

    await expect(
      prisma.item.count({ where: { format: "multipleChoice", skillId: withoutItems.id } }),
    ).resolves.toBe(1);

    expect(streamedSteps()).toStrictEqual([
      "writeTestOutQuestions:started",
      "testOutQuestionsReady:completed",
    ]);

    await expect(getChapterTestOut(path)).resolves.toMatchObject({
      testOut: { needsItems: [], questions: expect.arrayContaining([expect.anything()]) },
    });
  });

  it("fails, keeping what it wrote, when the test still can't start", async () => {
    const { path, withoutItems } = await chapterNeedingQuestions();

    vi.mocked(generatePlacementItems).mockImplementation(async (params) =>
      taskResult({
        skills: params.skills.map((skill) => ({
          quick: skill.quickCount > 0 ? [writtenItem] : [],
          requests: [],
          taps: [],
        })),
      }),
    );

    const skillIds = await neededSkills(path);

    await expect(testOutQuestionsWorkflow({ ...path, skillIds })).rejects.toThrow(
      StreamedRunFailureError,
    );

    expect(streamedSteps()).toStrictEqual(["writeTestOutQuestions:started", "workflowError:error"]);

    await expect(
      prisma.item.count({ where: { format: "multipleChoice", skillId: withoutItems.id } }),
    ).resolves.toBe(1);

    await expect(getChapterTestOut(path)).resolves.toMatchObject({
      testOut: { needsItems: skillIds, questions: [] },
    });
  });

  it("replaces consumed taps after a failed chapter test and keeps the unused quick question", async () => {
    const user = await userFixture();

    const { chapters, goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 2,
      phases: [1],
      userId: user.id,
    });

    mockSession(user.id);
    const path = { chapterId: chapters[0]!.id, goalId: goal.id };
    const skillId = skills[0]!.id;
    await lowGuessTapItems(skillId);
    const first = await getChapterTestOut(path);

    if (first.status !== "ready") {
      throw new Error("Expected the chapter test");
    }

    const used = first.testOut.questions.map(({ itemId }) => itemId);

    expect(used).toHaveLength(4);

    await expect(
      submitChapterTestOut({
        ...path,
        input: {
          answers: used.map((itemId) => ({ answer: { dontKnow: true }, durationMs: 1000, itemId })),
          requestId: crypto.randomUUID(),
        },
      }),
    ).resolves.toMatchObject({ outcome: { passed: false }, status: "ready" });

    await expect(getChapterTestOut(path)).resolves.toMatchObject({
      testOut: { needsItems: [skillId], questions: [] },
    });

    vi.mocked(generatePlacementItems).mockImplementation(async ({ skills: picks }) =>
      taskResult({
        skills: picks.map(({ tapCount }) => ({
          quick: [],
          requests: [],
          taps: orderTaps(tapCount),
        })),
      }),
    );

    const request = { ...path, skillIds: [skillId] };
    await testOutQuestionsWorkflow(request);
    const retake = await getChapterTestOut(path);

    expect(retake).toMatchObject({ testOut: { needsItems: [] } });

    const fresh = retake.status === "ready" ? retake.testOut.questions : [];

    expect(fresh).toHaveLength(4);
    expect(fresh.every(({ itemId }) => !used.includes(itemId))).toBe(true);

    await testOutQuestionsWorkflow(request);

    expect(
      vi.mocked(generatePlacementItems).mock.calls.map(([params]) => params.skills),
    ).toMatchObject([[{ quickCount: 0, tapCount: 3 }]]);
  });

  it("fails, on its stream and as a run, when no question could be written", async () => {
    const { path } = await chapterNeedingQuestions();
    vi.mocked(generatePlacementItems).mockRejectedValue(new Error("Provider unavailable"));

    await expect(
      testOutQuestionsWorkflow({ ...path, skillIds: await neededSkills(path) }),
    ).rejects.toThrow(StreamedRunFailureError);

    expect(streamedSteps()).toStrictEqual(["writeTestOutQuestions:started", "workflowError:error"]);
  });
});
