import { writeWritingPrompt } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { writingPromptRunFixture } from "../exams/essays/_test-utils/writing-prompt-run";
import { readBlockPayload } from "../sessions/block-payload";
import {
  PATH_NOW,
  PATH_TODAY,
  PATH_ZONE,
  pathGoalFixture,
  pick,
  settleItems,
} from "./_test-utils/path-goal";
import { readNext, skippedStop, startedStop } from "./_test-utils/play-stop";
import { startStop } from "./start-stop";

// Substitute the model boundary, while the prompt's write and its pick use the test database.
vi.mock("@zoonk/ai/tasks/items/write-writing-prompt", () => ({ writeWritingPrompt: vi.fn() }));

const FIRST_TASK = 15;
const STUDIED = FIRST_TASK + 3;
const ESSAY_KEY = `essay:${STUDIED}`;

const objective = { day: null, kind: "objective", minutes: 30, name: "Math", questions: 18 };

const written = {
  day: null,
  kind: "written",
  minutes: 70,
  name: "Written test",
  questions: 1,
  tasks: [{ count: 1, description: "Explain a cause", key: "short", lines: 20, points: 70 }],
};

function writePrompt() {
  vi.mocked(writeWritingPrompt).mockImplementationOnce(async ({ input }) => ({
    data: {
      aspects: [
        {
          criterionId: "answer",
          description: "Explain one cause",
          kind: "definitePoint",
          points: null,
          steps: null,
        },
      ],
      assessedSkillIds: input.skills.map(({ id }) => id),
      context: null,
      criteria: [{ id: "answer", name: "Explain the cause", points: null }],
      keyPoints: ["Explain one cause"],
      lines: null,
      question: "Explain what happened.",
      sampleOutline: "State the cause, then explain it.",
      title: "Explain what happened",
    },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "fixture",
      promptVersion: "fixture",
      provider: "fixture",
      requestedModel: "fixture",
      runId: "fixture",
      usage: {},
    },
    systemPrompt: "",
    usage: {
      inputTokenDetails: {
        cacheReadTokens: undefined,
        cacheWriteTokens: undefined,
        noCacheTokens: 0,
      },
      inputTokens: 0,
      outputTokenDetails: { reasoningTokens: undefined, textTokens: 0 },
      outputTokens: 0,
      totalTokens: 0,
    },
    userPrompt: "",
  }));
}

/**
 * An exam goal 18 lessons in, whose all-topic test came after the fifteenth: the place where a
 * weekly essay is due.
 */
async function essayGoalFixture({ writes }: { writes: boolean }) {
  freezeClock();
  vi.setSystemTime(PATH_NOW);

  const sections = writes ? [objective, written] : [objective];

  const blueprint = await examBlueprintFixture({
    structure: {
      formats: [],
      mock: {
        adaptive: false,
        citations: [],
        order: null,
        scoring: { description: "How it's scored", method: "raw" },
        sections,
        timeLimitMinutes: sections.reduce((sum, section) => sum + section.minutes, 0),
        totalQuestions: sections.reduce((sum, section) => sum + section.questions, 0),
      },
      rules: [],
      subjects: [],
    },
  });

  const fixture = await pathGoalFixture({
    chapters: [1, 2, 3].map((part) => ({ lessons: 9, title: `Algebra ${part}` })),
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  const { goal, items, lessons } = fixture;
  const next = pick(lessons, STUDIED);

  const studied = items.slice(
    0,
    items.findIndex((item) => item.lessonId === next.id),
  );

  await settleItems({ ids: studied.map(({ id }) => id) });

  const session = await studySessionFixture({
    goalId: goal.id,
    localDate: new Date(PATH_TODAY.getTime() - MS_PER_DAY),
    userId: goal.userId,
  });

  await studySessionBlockFixture({
    completedAt: new Date(PATH_NOW.getTime() - MS_PER_DAY),
    kind: "practice",
    payload: { longTask: { kind: "test", lessons: FIRST_TASK } },
    sessionId: session.id,
    status: "completed",
  });

  return { ...fixture, nextLessonKey: `lesson:${next.id}` };
}

describe("an essay between two blocks", () => {
  it("shows the written task's length before Start, asks for its prompt, then starts that task", async () => {
    const { goal, user } = await essayGoalFixture({ writes: true });
    const next = await readNext(goal.id);

    expect(next).toMatchObject({ block: { kind: "longTask" }, nextKey: ESSAY_KEY });

    expect(next.block.stops).toMatchObject([
      { canSkip: true, key: ESSAY_KEY, kind: "essay", minutes: written.minutes },
    ]);

    const input = { count: 1, goalId: goal.id, taskKey: "short", unit: "answer", userId: user.id };
    const start = { goalId: goal.id, stopKey: ESSAY_KEY, timeZone: PATH_ZONE };

    await expect(startStop(start)).resolves.toMatchObject({
      status: "writingNeeded",
      writing: { input, kind: "essay" },
    });

    await expect(
      prisma.studySessionBlock.count({ where: { kind: "produce", session: { goalId: goal.id } } }),
    ).resolves.toBe(0);

    writePrompt();
    const prompt = await writingPromptRunFixture({ ...input, unit: "answer" });
    await prompt.write();

    const { opening, stop } = await startedStop(start);
    const blockId = opening.kind === "essay" ? opening.blockId : "";
    const block = await prisma.studySessionBlock.findUniqueOrThrow({ where: { id: blockId } });

    expect(stop).toMatchObject({ kind: "essay", status: "active" });

    expect(block).toMatchObject({
      estimatedMinutes: written.minutes,
      kind: "produce",
      status: "active",
    });

    expect(readBlockPayload(block).writing).toMatchObject({ taskKey: "short", unit: "answer" });
  });

  it("starts on a second try whose prompt still isn't written, so its own screen asks for it", async () => {
    const { goal } = await essayGoalFixture({ writes: true });

    await expect(
      startStop({ afterWriting: true, goalId: goal.id, stopKey: ESSAY_KEY, timeZone: PATH_ZONE }),
    ).resolves.toMatchObject({ opening: { kind: "essay" }, status: "started" });
  });

  it("is passed for good by a skip, which goes on to the next lessons", async () => {
    const { goal, nextLessonKey } = await essayGoalFixture({ writes: true });

    await expect(skippedStop({ goalId: goal.id, stopKey: ESSAY_KEY })).resolves.toMatchObject({
      next: { block: { kind: "lessons" }, nextKey: nextLessonKey },
    });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });

  it("never comes for an exam that asks no written answer", async () => {
    const { goal, nextLessonKey } = await essayGoalFixture({ writes: false });

    await expect(readNext(goal.id)).resolves.toMatchObject({ nextKey: nextLessonKey });
  });
});
