import { writeWritingPrompt } from "@zoonk/ai/tasks/items/write-writing-prompt";
import { prisma } from "@zoonk/db";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { freezeClock } from "../_test-utils/frozen-clock";
import { writingPromptRunFixture } from "../exams/essays/_test-utils/writing-prompt-run";
import { readBlockPayload } from "../sessions/block-payload";
import { expectSet, readSetId, startedStop } from "./_test-utils/play-stop";
import { SET_NOW, SET_ZONE, finishedSets, pick, setGoalFixture } from "./_test-utils/set-goal";
import { getGoalNext } from "./get-goal-next";
import { skipStop } from "./skip-stop";
import { startStop } from "./start-stop";

// Substitute the model boundary, while the prompt's write and its pick use the test database.
vi.mock("@zoonk/ai/tasks/items/write-writing-prompt", () => ({ writeWritingPrompt: vi.fn() }));

const SETS_BEFORE = 6;
const TEST_AFTER_SET = 5;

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
 * An exam goal six studied sets in, whose all-topic test came after the fifth: the place where a
 * weekly essay is due.
 */
async function essayGoalFixture({ writes }: { writes: boolean }) {
  freezeClock();
  vi.setSystemTime(SET_NOW);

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

  const fixture = await setGoalFixture({
    chapters: [{ lessons: 9, title: "Algebra" }],
    goal: { examBlueprintId: blueprint.id, kind: "exam" },
  });

  await finishedSets({ count: SETS_BEFORE, goalId: fixture.goal.id });

  const fifth = await prisma.goalSet.findFirstOrThrow({
    where: { goalId: fixture.goal.id, number: TEST_AFTER_SET },
  });

  await prisma.goalSet.create({
    data: {
      finishedAt: fifth.finishedAt,
      goalId: fixture.goal.id,
      kind: "test",
      number: TEST_AFTER_SET,
      openedAt: new Date(fifth.openedAt.getTime() + MS_PER_MINUTE / 2),
      phase: 0,
      stops: {
        create: [{ finishedAt: SET_NOW, key: "test", kind: "test", position: 0, status: "done" }],
      },
      title: null,
    },
  });

  return fixture;
}

async function readNext(goalId: string) {
  const result = await getGoalNext({ goalId });
  return expectSet(result.status === "ready" ? result.next : undefined);
}

describe("an essay between two sets", () => {
  it("shows the written task's length before Start, asks for its prompt, then starts that task", async () => {
    const { goal, user } = await essayGoalFixture({ writes: true });
    const next = await readNext(goal.id);

    expect(next).toMatchObject({ nextKey: "essay", set: { kind: "essay" } });

    expect(next.set.stops).toMatchObject([
      { canSkip: true, key: "essay", kind: "essay", minutes: written.minutes },
    ]);

    const input = { count: 1, goalId: goal.id, taskKey: "short", unit: "answer", userId: user.id };
    const setId = await readSetId(goal.id);
    const start = { goalId: goal.id, setId, stopKey: "essay", timeZone: SET_ZONE };

    await expect(startStop(start)).resolves.toMatchObject({
      status: "writingNeeded",
      writing: { input, kind: "essay" },
    });

    await expect(prisma.goalSet.count({ where: { goalId: goal.id, kind: "essay" } })).resolves.toBe(
      0,
    );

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
      startStop({
        afterWriting: true,
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: "essay",
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({ opening: { kind: "essay" }, status: "started" });
  });

  it("is passed by a skip, which opens the next lessons", async () => {
    const { goal, lessons } = await essayGoalFixture({ writes: true });

    await expect(
      skipStop({
        goalId: goal.id,
        setId: await readSetId(goal.id),
        stopKey: "essay",
        timeZone: SET_ZONE,
      }),
    ).resolves.toMatchObject({
      next: { nextKey: `lesson:${pick(lessons, 0).id}`, set: { kind: "lessons" } },
      status: "skipped",
    });

    await expect(
      prisma.goalSet.findFirst({ where: { goalId: goal.id, kind: "essay" } }),
    ).resolves.toMatchObject({ finishedAt: expect.any(Date), number: SETS_BEFORE });
  });

  it("never comes for an exam that asks no written answer", async () => {
    const { goal, lessons } = await essayGoalFixture({ writes: false });

    await expect(readNext(goal.id)).resolves.toMatchObject({
      nextKey: `lesson:${pick(lessons, 0).id}`,
      set: { kind: "lessons" },
    });
  });
});
