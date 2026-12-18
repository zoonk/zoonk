import { type LessonPlaceInput } from "@zoonk/core/lesson-player/lesson-place-contract";
import { CASE_WEAK_PATH } from "@zoonk/testing/fixtures/chapter-case";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { caseStep, teachingStep } from "../preview/preview-steps";

function next() {
  return page.getByRole("button", { name: /^Continue/u }).click();
}

function previous() {
  return page.getByRole("button", { name: "Previous screen" }).click();
}

function saves() {
  return vi.fn((_input: LessonPlaceInput) => Promise.resolve({ status: "updated" as const }));
}

describe("remembering a lesson's place", () => {
  afterEach(() => localStorage.clear());

  it("recovers the reading and revealed guess for the original learner after leaving offline", async () => {
    const guess = teachingStep("hook");
    const reading = teachingStep("explanation");
    const lesson = buildLesson([guess, reading, teachingStep("check")]);
    const run = startedRun();
    const slow = Promise.withResolvers<{ status: "updated" }>();
    const offline = vi.fn().mockReturnValueOnce(slow.promise).mockResolvedValue(null);

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { startLesson: async () => run, updateLessonPlace: offline }),
      lesson,
    });

    expect(offline).not.toHaveBeenCalled();

    await page.getByRole("radio", { exact: true, name: "No" }).click();
    await page.getByRole("button", { name: /^See answer/u }).click();
    await next();

    await expect.poll(() => offline.mock.calls.length).toBe(2);

    globalThis.dispatchEvent(new Event("online"));

    await expect.poll(() => offline.mock.calls.length).toBe(3);

    first.unmount();
    slow.resolve({ status: "updated" });

    const updateLessonPlace = saves();
    const adapters = buildAdapters(lesson, { updateLessonPlace });
    const other = renderLessonPlayer({ adapters, lesson, viewer: { learnerId: "other" } });

    await expect.element(page.getByRole("radio", { exact: true, name: "No" })).toBeVisible();
    expect(updateLessonPlace).not.toHaveBeenCalled();

    other.unmount();
    renderLessonPlayer({ adapters, lesson });

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

    expect(updateLessonPlace).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ runId: run.runId }),
    );

    await previous();

    await expect.element(page.getByRole("status").filter({ hasText: "Good guess!" })).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("opens past a scored check and keeps the verdict one screen back", async () => {
    const check = teachingStep("check");
    const lesson = buildLesson([teachingStep("explanation"), check, teachingStep("summary")]);
    const updateLessonPlace = saves();
    const adapters = buildAdapters(lesson, { updateLessonPlace });
    const first = renderLessonPlayer({ adapters, lesson });

    const right = "Where the electron is most likely to be found";
    await next();
    await page.getByRole("radio", { name: right }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

    first.unmount();

    const place = updateLessonPlace.mock.lastCall?.[0].place;
    const resume = [runAnswer({ answer: { kind: "check", optionId: "likely" }, stepId: check.id })];

    const reopen = {
      ...adapters,
      startLesson: async () => ({ ...startedRun({ answers: resume }), place }),
    };

    renderLessonPlayer({ adapters: reopen, lesson, place, resume });

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await previous();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
    expect(adapters.checkStep).toHaveBeenCalledOnce();
  });

  it("returns to the confirmed decision, then to the saved case debrief", async () => {
    const challenge = caseStep();
    const lesson = buildLesson([challenge]);
    const updateLessonPlace = saves();
    const adapters = buildAdapters(lesson, { updateLessonPlace });
    const first = renderLessonPlayer({ adapters, lesson });

    await page.getByRole("button", { name: /^Start/u }).click();
    await page.getByRole("radio", { name: "Go ahead and launch" }).click();
    await page.getByRole("button", { name: /^See result/u }).click();
    await page.getByRole("radio", { name: "Keep it live" }).click();
    first.unmount();

    const place = updateLessonPlace.mock.lastCall?.[0].place;
    const again = renderLessonPlayer({ adapters, lesson, place });

    await expect.element(page.getByRole("radio", { name: "Keep it live" })).not.toBeChecked();
    await expect.element(page.getByRole("button", { name: /^See result/u })).toBeDisabled();

    again.unmount();

    const answer = { choices: CASE_WEAK_PATH, kind: "simulation" as const };

    renderLessonPlayer({
      adapters,
      lesson,
      place,
      resume: [runAnswer({ answer, isCorrect: false, stepId: challenge.id })],
    });

    await expect.element(page.getByText(/the early gap was chance/u)).toBeVisible();
    expect(adapters.checkStep).not.toHaveBeenCalled();
  });

  it("restores a writing sample behind the summary and finishes without counting an answer", async () => {
    const writing = teachingStep("typedAnswer");
    const lesson = buildLesson([writing, teachingStep("summary")]);
    const updateLessonPlace = saves();

    const first = renderLessonPlayer({
      adapters: buildAdapters(lesson, { updateLessonPlace }),
      lesson,
    });

    await page.getByRole("button", { name: "I don’t know yet" }).click();
    await next();
    first.unmount();

    const place = updateLessonPlace.mock.lastCall?.[0].place;

    const adapters = buildAdapters(lesson, {
      startLesson: async () => ({ ...startedRun(), place }),
    });

    renderLessonPlayer({ adapters, lesson, takeNavigationStart: () => true });

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await previous();

    await expect.element(page.getByText(writing.content.sampleAnswer)).toBeVisible();

    await next();
    await next();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();

    expect(adapters.completeLesson).toHaveBeenCalledExactlyOnceWith({
      runId: expect.any(String),
      skippedWritingStepIds: [writing.id],
    });

    expect(adapters.checkStep).not.toHaveBeenCalled();
  });
});
