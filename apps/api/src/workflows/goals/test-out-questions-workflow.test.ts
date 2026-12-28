import { generatePlacementItems } from "@zoonk/ai/tasks/items/placement-items";
import { QUESTION_COST_MICROS } from "@zoonk/core/entitlements/limits";
import { getTestOut } from "@zoonk/core/learner/test-out/get-test-out";
import { startTestOut } from "@zoonk/core/learner/test-out/start-test-out";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { assert, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import {
  acceptCompany,
  payingCompany,
} from "../../../../../packages/core/src/_test-utils/company-learner";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { learnerGoalFixture } from "../../../../../packages/core/src/learner/_test-utils/learner-goal";
import { lowGuessTapItems } from "../../../../../packages/core/src/learner/_test-utils/placement-tap-items";
import { takeTestOut } from "../../../../../packages/core/src/learner/_test-utils/test-out";
import { StreamedRunFailureError } from "../_shared/streamed-run-failure";
import { streamedSteps } from "../_test-utils/parse-stream-events";
import { testOutQuestionsWorkflow } from "./test-out-questions-workflow";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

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

/** A chapter of two skills: one with its quick question, one with none, neither with taps. */
async function chapterNeedingQuestions() {
  const user = await userFixture();

  const { chapters, goal, skills } = await learnerGoalFixture({
    itemsPerSkill: 1,
    rounds: [2],
    userId: user.id,
  });

  const [withoutItems] = skills;

  if (!withoutItems) {
    throw new Error("Expected the chapter's skills");
  }

  await db.delete(tables.items).where(eq(tables.items.skillId, withoutItems.id));
  mockSession(user.id);

  return { path: { chapterId: chapters[0]?.id ?? "", goalId: goal.id }, withoutItems };
}

/** The learner's start, which opens an empty sitting and says what the run must write. */
async function startWriting({ chapterId, goalId }: { chapterId: string; goalId: string }) {
  const started = await startTestOut({ goalId, scope: { chapterId } });

  if (started.status !== "write") {
    throw new Error(`Expected questions to write, got ${started.status}`);
  }

  return { goalId, testOutId: started.testOutId, ...started.write };
}

async function readQuestions(request: { goalId: string; testOutId: string }) {
  const read = await getTestOut(request);
  return read.status === "ready" ? read.testOut.questions : [];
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

    const request = await startWriting(path);

    await expect(testOutQuestionsWorkflow(request)).resolves.toStrictEqual({ status: "written" });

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
      db.$count(
        tables.items,
        matching.items({ format: "multipleChoice", skillId: withoutItems.id }),
      ),
    ).resolves.toBe(1);

    expect(streamedSteps()).toStrictEqual([
      "writeTestOutQuestions:started",
      "testOutQuestionsReady:completed",
    ]);

    await expect(readQuestions(request)).resolves.toHaveLength(8);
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

    const request = await startWriting(path);

    await expect(testOutQuestionsWorkflow(request)).rejects.toThrow(StreamedRunFailureError);

    vi.mocked(generatePlacementItems).mockRejectedValue(new Error("offline"));
    const retry = await startWriting(path);

    const records = () =>
      db.query.usageRecords.findMany({
        columns: { costMicros: true, releasedAt: true },
        orderBy: { createdAt: "asc" },
        where: { userId: request.claim.userId },
      });

    // The second run spends again, on the use the first one took.
    await expect(records()).resolves.toStrictEqual([
      { costMicros: 8 * QUESTION_COST_MICROS, releasedAt: null },
      { costMicros: 8 * QUESTION_COST_MICROS, releasedAt: expect.any(Date) },
    ]);

    // Asking again while it runs doesn't.
    await startWriting(path);

    await expect(records()).resolves.toHaveLength(2);

    await expect(testOutQuestionsWorkflow(retry)).rejects.toThrow(StreamedRunFailureError);

    await expect(
      db.query.usageRecords.findFirst({ where: { id: request.claim.usageId } }).then(foundRow),
    ).resolves.toMatchObject({ countedAt: expect.any(Date), releasedAt: null });

    expect(streamedSteps()).toStrictEqual([
      "writeTestOutQuestions:started",
      "workflowError:error",
      "writeTestOutQuestions:started",
      "workflowError:error",
    ]);

    await expect(
      db.$count(
        tables.items,
        matching.items({ format: "multipleChoice", skillId: withoutItems.id }),
      ),
    ).resolves.toBe(1);

    await expect(readQuestions(request)).resolves.toStrictEqual([]);
  });

  it("replaces consumed taps after a failed chapter test and keeps the unused quick question", async () => {
    const user = await userFixture();

    const { chapters, goal, skills } = await learnerGoalFixture({
      itemsPerSkill: 2,
      rounds: [1],
      userId: user.id,
    });

    mockSession(user.id);
    const path = { chapterId: chapters[0]!.id, goalId: goal.id };
    const skillId = skills[0]!.id;
    await lowGuessTapItems(skillId);

    const first = await takeTestOut({
      answer: () => ({ dontKnow: true }),
      goalId: goal.id,
      scope: { chapterId: path.chapterId },
    });

    expect(first.finished).toMatchObject({ testOut: { result: { passed: false } } });

    const used = first.testOut.questions.map(({ itemId }) => itemId);

    expect(used).toHaveLength(4);

    const request = await startWriting(path);

    expect(request.skillIds).toStrictEqual([skillId]);

    vi.mocked(generatePlacementItems).mockImplementation(async ({ skills: picks }) =>
      taskResult({
        skills: picks.map(({ tapCount }) => ({
          quick: [],
          requests: [],
          taps: orderTaps(tapCount),
        })),
      }),
    );

    await testOutQuestionsWorkflow(request);
    const fresh = await readQuestions(request);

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

    const request = await startWriting(path);

    await expect(testOutQuestionsWorkflow(request)).rejects.toThrow(StreamedRunFailureError);

    await expect(
      db.query.usageRecords.findFirst({ where: { id: request.claim.usageId } }).then(foundRow),
    ).resolves.toMatchObject({ releasedAt: expect.any(Date) });

    const retry = await startWriting(path);

    expect(retry.claim.usageId).not.toBe(request.claim.usageId);
    expect(retry.testOutId).toBe(request.testOutId);

    expect(streamedSteps()).toStrictEqual(["writeTestOutQuestions:started", "workflowError:error"]);
  });

  it("puts a company's learner's questions on its hold, and ends it even when none is written", async () => {
    onTestFinished(() => {
      vi.unstubAllEnvs();
    });

    const { path } = await chapterNeedingQuestions();
    const { chapterId, goalId } = path;
    const { organizationId } = await payingCompany();

    const { userId } = await db
      .update(tables.goals)
      .set({ organizationId })
      .where(eq(tables.goals.id, goalId))
      .returning({ userId: tables.goals.userId })
      .then(foundRow);

    await acceptCompany({ goalId, organizationId, userId });
    vi.mocked(generatePlacementItems).mockRejectedValue(new Error("Provider unavailable"));

    const started = await startTestOut({ goalId, scope: { chapterId } });
    assert(started.status === "write");

    await expect(
      testOutQuestionsWorkflow({
        analytics: started.analytics,
        goalId,
        testOutId: started.testOutId,
        ...started.write,
      }),
    ).rejects.toThrow(StreamedRunFailureError);

    const hold = await db.query.brandHolds.findFirst({ where: { organizationId } }).then(foundRow);
    const { calls } = vi.mocked(generatePlacementItems).mock;

    expect(calls.map(([{ analytics }]) => analytics?.holdId)).toStrictEqual(
      calls.map(() => hold.id),
    );

    expect(calls).not.toHaveLength(0);
    expect(hold.settledAt).toStrictEqual(expect.any(Date));
  });
});
