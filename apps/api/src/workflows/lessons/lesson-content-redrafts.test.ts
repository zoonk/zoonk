import { randomUUID } from "node:crypto";
import { generateLessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec";
import { judgePicture } from "@zoonk/ai/tasks/lesson-spec/picture-need";
import { fixLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import { writeLessonDraft } from "@zoonk/ai/tasks/lesson-writer/lesson-writer";
import { checkLessonQuality } from "@zoonk/ai/tasks/quality/lesson-quality-check";
import { openSetAsideOf } from "@zoonk/core/library/lessons/redraft-set-aside-lesson";
import { db, foundRow } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  heldBackDraftFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { heldBackDraft } from "../_test-utils/held-back-draft";
import { getStreamedEvents } from "../_test-utils/parse-stream-events";
import { recordedLessonFixture } from "../_test-utils/recorded-lesson";
import { recordedOutput } from "../_test-utils/recorded-outputs";
import { lessonContentWorkflow } from "./lesson-content-workflow";

type RecordedSpec = Awaited<ReturnType<typeof generateLessonSpec>>["data"];
type RecordedDraft = Awaited<ReturnType<typeof writeLessonDraft>>["data"];

const recordedSpec = recordedOutput<RecordedSpec>("lesson-spec");
const recordedDraft = recordedOutput<RecordedDraft>("lesson-draft");

const SOL = "openai/gpt-6-sol";
const OPUS = "anthropic/claude-opus-5.6";

function mockDrafts(held: number) {
  Array.from({ length: held }).forEach(() =>
    vi
      .mocked(writeLessonDraft)
      .mockImplementationOnce(async (params) => taskResult(heldBackDraft, { model: params.model })),
  );
}

async function plannedLesson(attrs: Parameters<typeof recordedLessonFixture>[0] = {}) {
  const [chapter, user] = await Promise.all([
    libraryChapterFixture({ title: "How vaccines train the immune system" }),
    userFixture(),
  ]);

  const lesson = await recordedLessonFixture({
    homeChapterId: chapter.id,
    level: "overview",
    spec: recordedSpec.lessons[0],
    specStatus: "completed",
    ...attrs,
  });

  const goal = await goalFixture({ userId: user.id });
  const plan = await planFixture({ goalId: goal.id });

  const [item] = await Promise.all([
    planItemFixture({ lessonId: lesson.id, planId: plan.id }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id }),
  ]);

  return { item, lesson };
}

function writeSteps() {
  return getStreamedEvents()
    .filter((event) => event.step === "writeLesson")
    .map((event) => String(event.status));
}

describe("lesson content redrafts", () => {
  beforeEach(() => {
    vi.mocked(generateLessonSpec).mockResolvedValue({ ...taskResult(recordedSpec), trace: [] });
    vi.mocked(judgePicture).mockResolvedValue(true);

    vi.mocked(writeLessonDraft).mockImplementation(async (params) =>
      taskResult(recordedDraft, { model: params.model }),
    );

    vi.mocked(fixLessonDraft).mockResolvedValue(
      taskResult({ changedScreens: [2], lesson: heldBackDraft }),
    );
  });

  it("drafts a lesson its checks held back again in the same run, told why, and publishes it", async () => {
    const { lesson } = await plannedLesson();
    mockDrafts(1);

    await expect(
      lessonContentWorkflow({ forExam: true, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "ready" });

    expect(writeLessonDraft).toHaveBeenCalledTimes(2);

    expect(checkLessonQuality).not.toHaveBeenCalled();

    expect(vi.mocked(writeLessonDraft).mock.calls[1]?.[0]).toMatchObject({
      heldBackProblems: [expect.objectContaining({ screen: 2 })],
      model: OPUS,
    });

    expect(writeSteps()).toStrictEqual(["started", "started", "completed"]);

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", heldBackDrafts: [], setAsideAt: null });
  });

  it("keeps the same writer for every draft, then sets the lesson aside and the plan moves on", async () => {
    const { item, lesson } = await plannedLesson();
    mockDrafts(3);

    await expect(
      lessonContentWorkflow({ forExam: true, lessonId: lesson.id }),
    ).resolves.toStrictEqual({ lessonId: lesson.id, status: "heldBack" });

    expect(vi.mocked(writeLessonDraft).mock.calls.map(([params]) => params.model)).toStrictEqual([
      OPUS,
      OPUS,
      OPUS,
    ]);

    const [stored, planItem] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: item.id } }),
    ]);

    expect(stored.contentStatus).toBe("failed");
    expect(stored.setAsideAt).toBeInstanceOf(Date);
    expect(stored.heldBackDrafts).toHaveLength(3);
    expect(planItem).toBeUndefined();

    expect(getStreamedEvents().at(-1)).toMatchObject({ status: "error", step: "workflowError" });
  });

  it("leaves a company's own as it is once it's set aside, until the company asks for it again", async () => {
    const { id: organizationId } = await organizationFixture();
    const { lesson } = await plannedLesson({ organizationId, visibility: "private" });
    const { id: lessonId } = lesson;
    mockDrafts(3);
    await lessonContentWorkflow({ lessonId });
    vi.mocked(writeLessonDraft).mockClear();

    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({
      status: "heldBack",
    });

    expect(writeLessonDraft).not.toHaveBeenCalled();

    const openFor = (company: string) =>
      db.transaction((tx) =>
        openSetAsideOf(tx, { lessonIds: [lessonId], organizationId: company }),
      );

    await expect(openFor(randomUUID())).resolves.toStrictEqual([]);
    await expect(openFor(organizationId)).resolves.toStrictEqual([lessonId]);
    await expect(lessonContentWorkflow({ lessonId })).resolves.toMatchObject({ status: "ready" });

    expect(writeLessonDraft).toHaveBeenCalledOnce();
  });

  it("sets a private lesson aside once its fix passes leave it held back, with no fresh draft", async () => {
    const owner = await userFixture();
    const { item, lesson } = await plannedLesson({ ownerId: owner.id, visibility: "private" });
    mockDrafts(1);

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "heldBack",
    });

    expect(writeLessonDraft).toHaveBeenCalledOnce();
    expect(fixLessonDraft).toHaveBeenCalledOnce();

    const [stored, planItem] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
      db.query.planItems.findFirst({ where: { id: item.id } }),
    ]);

    expect(stored.setAsideAt).toBeInstanceOf(Date);
    expect(stored.heldBackDrafts).toHaveLength(1);
    expect(planItem).toBeUndefined();
  });

  it("finishes the drafts an earlier run left: a lesson held back once gets two more", async () => {
    const { lesson } = await plannedLesson({
      contentStatus: "failed",
      heldBackDrafts: [heldBackDraftFixture({ model: SOL })],
    });

    mockDrafts(2);

    await expect(
      lessonContentWorkflow({ forExam: true, lessonId: lesson.id }),
    ).resolves.toMatchObject({ status: "heldBack" });

    expect(vi.mocked(writeLessonDraft).mock.calls.map(([params]) => params.model)).toStrictEqual([
      OPUS,
      OPUS,
    ]);
  });

  it("sets a remedial lesson aside when its writer exhausts workflow retries", async () => {
    const { lesson } = await plannedLesson();
    vi.mocked(writeLessonDraft).mockRejectedValueOnce(new Error("Provider failed"));

    await expect(
      lessonContentWorkflow({ forExam: true, lessonId: lesson.id, remedial: true }),
    ).rejects.toThrow("Provider failed");

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed", setAsideAt: expect.any(Date) });
  });

  it("never writes a lesson set aside after its last draft", async () => {
    const { lesson } = await plannedLesson({
      contentStatus: "failed",
      heldBackDrafts: [heldBackDraftFixture(), heldBackDraftFixture(), heldBackDraftFixture()],
      setAsideAt: new Date(),
    });

    await expect(lessonContentWorkflow({ lessonId: lesson.id })).resolves.toStrictEqual({
      lessonId: lesson.id,
      status: "heldBack",
    });

    expect(writeLessonDraft).not.toHaveBeenCalled();

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "failed", heldBackDrafts: expect.any(Array) });
  });
});
