import { randomUUID } from "node:crypto";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  heldBackDraftFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { temperatureSpec, writtenTemperatureLesson } from "../quality/_test-utils/written-lessons";

const SOL = "openai/gpt-6-sol";
const OPUS = "anthropic/claude-opus-5.6";

function taskResult<T>(data: T, model: string) {
  return {
    data,
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model,
      promptVersion: "test-prompt",
      provider: "test",
      requestedModel: model,
      runId: randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  };
}

const FILLER = "It's worth noting that zero is a mark.";

function mockDraft({ heldBack, model }: { heldBack: boolean; model: string }) {
  const written = writtenTemperatureLesson();

  const lesson = heldBack
    ? {
        ...written,
        screens: written.screens.map((screen, index) =>
          index === 4 && screen.kind === "explanation" ? { ...screen, text: FILLER } : screen,
        ),
      }
    : written;

  vi.mocked(writeLessonDraft).mockResolvedValueOnce(taskResult(lesson, model));

  if (heldBack) {
    vi.mocked(checkLessonQuality).mockResolvedValueOnce(taskResult({ issues: [] }, OPUS));

    vi.mocked(fixLessonDraft).mockResolvedValueOnce(
      taskResult({ changedScreens: [], lesson }, SOL),
    );
  }
}

async function claimedLesson(attrs: Parameters<typeof libraryLessonFixture>[0] = {}) {
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ name: "Add a rise to a temperature below zero" });

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    spec: temperatureSpec(),
    specStatus: "completed",
    ...attrs,
  });

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  return { lesson, workflowRunId };
}

async function plannedLesson(lessonId: string) {
  const user = await userFixture();
  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });
  const other = await libraryLessonFixture({ contentStatus: "completed" });

  const [today, yesterday, item, otherItem] = await Promise.all([
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    studySessionFixture({
      goalId: goal.id,
      localDate: new Date(Date.UTC(2026, 0, 1)),
      userId: user.id,
    }),
    planItemFixture({ lessonId, planId: plan.id, position: 0 }),
    planItemFixture({ lessonId: other.id, planId: plan.id, position: 1 }),
  ]);

  const [block, nextBlock, pastBlock] = await Promise.all([
    studySessionBlockFixture({ lessonId, position: 0, sessionId: today.id, status: "active" }),
    studySessionBlockFixture({
      lessonId: other.id,
      position: 1,
      sessionId: today.id,
      status: "completed",
    }),
    studySessionBlockFixture({
      lessonId,
      position: 0,
      sessionId: yesterday.id,
      status: "completed",
    }),
  ]);

  return { block, item, nextBlock, otherItem, pastBlock };
}

async function redraft({ lessonId, workflowRunId }: { lessonId: string; workflowRunId: string }) {
  await expect(
    claimLibraryGeneration({ id: lessonId, target: "lessonContent", workflowRunId }),
  ).resolves.toBe("claimed");

  return writeLessonContent({ lessonId, workflowRunId });
}

function readLesson(lessonId: string) {
  return db.query.lessons.findFirst({ where: { id: lessonId } }).then(foundRow);
}

describe("held-back lessons", () => {
  it("drafts a held-back lesson again with its findings, with its chosen writer, then sets it aside so plans move on", async () => {
    const { lesson, workflowRunId } = await claimedLesson();
    const planned = await plannedLesson(lesson.id);

    mockDraft({ heldBack: true, model: SOL });

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "heldBack" },
    );

    const first = await readLesson(lesson.id);

    expect(first).toMatchObject({
      contentStatus: "pending",
      heldBackDrafts: [
        {
          model: SOL,
          problems: [{ problem: expect.any(String), screen: 4 }],
          runId: workflowRunId,
        },
      ],
      setAsideAt: null,
    });

    mockDraft({ heldBack: true, model: SOL });
    await redraft({ lessonId: lesson.id, workflowRunId });

    expect(vi.mocked(writeLessonDraft).mock.calls[1]?.[0]).toMatchObject({
      heldBackProblems: [expect.objectContaining({ screen: 4 })],
      model: OPUS,
    });

    await expect(readLesson(lesson.id)).resolves.toMatchObject({
      contentStatus: "pending",
      setAsideAt: null,
    });

    mockDraft({ heldBack: true, model: OPUS });
    await redraft({ lessonId: lesson.id, workflowRunId });

    const lastDraft = vi.mocked(writeLessonDraft).mock.calls[2]?.[0];

    expect(lastDraft?.model).toBe(OPUS);
    expect(lastDraft?.heldBackProblems).toHaveLength(2);

    expect(checkLessonQuality).toHaveBeenCalledTimes(3);

    const setAside = await readLesson(lesson.id);

    expect(setAside.contentStatus).toBe("failed");
    expect(setAside.setAsideAt).toBeInstanceOf(Date);
    expect(setAside.heldBackDrafts).toHaveLength(3);

    const [item, otherItem, block, nextBlock, pastBlock] = await Promise.all([
      db.query.planItems.findFirst({ where: { id: planned.item.id } }),
      db.query.planItems.findFirst({ where: { id: planned.otherItem.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: planned.block.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: planned.nextBlock.id } }).then(foundRow),
      db.query.studySessionBlocks.findFirst({ where: { id: planned.pastBlock.id } }).then(foundRow),
    ]);

    expect([item, otherItem.status]).toStrictEqual([undefined, "todo"]);

    expect([block.status, nextBlock.status, pastBlock.status]).toStrictEqual([
      "skipped",
      "completed",
      "completed",
    ]);
  });

  it("clears the held-back drafts when a later draft is published", async () => {
    const { lesson, workflowRunId } = await claimedLesson({
      contentStatus: "running",
      heldBackDrafts: [heldBackDraftFixture()],
    });

    mockDraft({ heldBack: false, model: SOL });
    vi.mocked(checkLessonQuality).mockResolvedValueOnce(taskResult({ issues: [] }, OPUS));

    await expect(writeLessonContent({ lessonId: lesson.id, workflowRunId })).resolves.toMatchObject(
      { status: "published" },
    );

    expect(vi.mocked(writeLessonDraft).mock.calls[0]?.[0].heldBackProblems).toStrictEqual([
      { problem: "The option marked correct is wrong.", screen: 3 },
    ]);

    await expect(readLesson(lesson.id)).resolves.toMatchObject({
      contentStatus: "running",
      heldBackDrafts: [],
      setAsideAt: null,
    });
  });
});
