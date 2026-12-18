import { randomUUID } from "node:crypto";
import { writeLessonActivities } from "@zoonk/ai/tasks/lesson-writer/lesson-activities";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { prisma } from "@zoonk/db";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it, vi } from "vitest";
import { settlePublishedDraft } from "../../_test-utils/settle-published-draft";
import { writeLessonContent } from "../../_test-utils/write-lesson-content";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { readingTemperatureLesson } from "./_test-utils/reading-lessons";
import { temperatureSpec, writtenTemperatureLesson } from "./_test-utils/written-lessons";
import {
  draftPublishedInstruments,
  rewritePublishedInstruments,
  writePublishedInstruments,
} from "./published-instruments";

const ACTIVITY = 5;

function provenance(model = "anthropic/claude-opus-5.5") {
  return {
    generatedAt: new Date().toISOString(),
    latencyMs: 1,
    model,
    promptVersion: "test-prompt",
    provider: "test",
    requestedModel: model,
    runId: randomUUID(),
    usage: {},
  };
}

function numberLine(): string {
  const screen = writtenTemperatureLesson().screens[ACTIVITY];

  if (screen?.kind !== "activity") {
    throw new Error("The written lesson's number line is an activity.");
  }

  return screen.content;
}

function mockActivity(content: string) {
  vi.mocked(writeLessonActivities).mockResolvedValueOnce({
    data: [{ index: ACTIVITY, screen: { content, kind: "activity", template: "numberLine" } }],
    explores: [],
    provenance: provenance(),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
    wayBacks: [],
  });
}

function wrongAnswer(): string {
  const content = JSON.parse(numberLine()) as { check: object };
  return JSON.stringify({ ...content, check: { ...content.check, answer: 6 } });
}

async function publishReadingLesson() {
  const workflowRunId = randomUUID();
  const skill = await skillFixture({ name: "Add a rise to a temperature below zero" });

  const lesson = await libraryLessonFixture({
    contentRunId: workflowRunId,
    contentStatus: "running",
    spec: temperatureSpec(),
    specStatus: "completed",
  });

  await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

  vi.mocked(writeLessonDraft).mockResolvedValueOnce({
    data: readingTemperatureLesson(),
    provenance: provenance(),
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });

  const result = await writeLessonContent({ lessonId: lesson.id, workflowRunId });

  if (result.status !== "published") {
    throw new Error(`The test lesson wasn't published: ${result.status}`);
  }

  await completeLessonContent({ lessonId: lesson.id, workflowRunId });

  return { lessonId: lesson.id, plan: result.check, workflowRunId: randomUUID() };
}

function listKinds(lessonId: string, version: number) {
  return prisma.step
    .findMany({
      orderBy: { position: "asc" },
      select: { kind: true },
      where: { lessonId, version },
    })
    .then((steps) => steps.map((step) => step.kind));
}

describe(writePublishedInstruments, () => {
  it("writes the plan's activity into the published reading lesson and stages the reviewed version with it", async () => {
    const published = await publishReadingLesson();

    expect(published.plan.instruments).toBe(true);
    await expect(listKinds(published.lessonId, 1)).resolves.toContain("check");

    mockActivity(numberLine());

    const written = await writePublishedInstruments(published);

    if (written.status !== "written") {
      throw new Error(`Nothing was written: ${written.status}`);
    }

    expect(written.failed).toStrictEqual([]);
    expect(vi.mocked(writeLessonActivities).mock.calls[0]?.[0].indexes).toStrictEqual([ACTIVITY]);

    vi.mocked(checkLessonQuality).mockResolvedValueOnce({
      data: { issues: [] },
      provenance: provenance("google/gemini-4-neon"),
      systemPrompt: "",
      usage: {} as never,
      userPrompt: "",
    });

    const settled = await settlePublishedDraft(await draftPublishedInstruments(written));

    expect(settled).toMatchObject({ status: "republished", version: 2 });

    const kinds = await listKinds(published.lessonId, 2);

    expect(kinds[ACTIVITY]).toBe("activity");
  });

  it("writes a failed activity once more with what failed, and keeps the reading screen when it fails again", async () => {
    const published = await publishReadingLesson();
    mockActivity(wrongAnswer());

    const written = await writePublishedInstruments(published);

    if (written.status !== "written") {
      throw new Error(`Nothing was written: ${written.status}`);
    }

    expect(written.failed.map(({ index }) => index)).toStrictEqual([ACTIVITY]);
    expect(written.lesson.screens[ACTIVITY]?.kind).toBe("check");

    mockActivity(wrongAnswer());
    const rewritten = await rewritePublishedInstruments(written);

    expect(vi.mocked(writeLessonActivities).mock.calls[1]?.[0].problems).toStrictEqual(
      written.failed[0]?.problems.map((problem) => ({
        problem,
        screen: ACTIVITY,
        source: "check",
      })),
    );

    if (rewritten.status !== "written") {
      throw new Error(`Nothing was rewritten: ${rewritten.status}`);
    }

    expect(rewritten.failed.map(({ index }) => index)).toStrictEqual([ACTIVITY]);
    await expect(draftPublishedInstruments(rewritten)).resolves.toStrictEqual({ status: "passed" });
    expect(checkLessonQuality).not.toHaveBeenCalled();
  });

  it("keeps an activity its second try fixes", async () => {
    const published = await publishReadingLesson();
    mockActivity(wrongAnswer());
    const written = await writePublishedInstruments(published);

    if (written.status !== "written") {
      throw new Error(`Nothing was written: ${written.status}`);
    }

    mockActivity(numberLine());
    const rewritten = await rewritePublishedInstruments(written);

    expect(rewritten).toMatchObject({
      failed: [],
      lesson: { screens: expect.arrayContaining([expect.objectContaining({ kind: "activity" })]) },
      status: "written",
    });
  });
});
