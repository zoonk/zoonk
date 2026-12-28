import {
  numberedCheckContent,
  playableStepContent,
} from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { press } from "../_test-utils/activity-player";
import { PICTURE_POLL_MS, pollPictures } from "../_test-utils/poll-pictures";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import {
  contentStep,
  explanationStep,
  inlineImage,
  numberedCheckStep,
} from "../preview/preview-steps";

const OVARY = numberedCheckContent.options.find((option) => option.isCorrect);
const NEXT = { text: "Seeds grow inside the ovary.", title: "Inside the ovary" };

describe("numbered pictures", () => {
  it("asks which number marks a part, on the picture with the numbers", async () => {
    renderLessonPlayer({ lesson: buildLesson([numberedCheckStep()]) });

    await expect
      .element(page.getByRole("img", { name: numberedCheckContent.image.alt }))
      .toBeVisible();

    await expectAccessibleScreen("a numbered picture question");

    await page.getByRole("radio", { name: OVARY?.text }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
  });

  it("waits for a numbered picture before taking answers", async () => {
    const getLessonPictures = pollPictures();
    const step = numberedCheckStep({ drawn: false, imagePending: true });
    const lesson = buildLesson([step]);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { getLessonPictures }), lesson });

    await Promise.all(
      numberedCheckContent.options.map(async (option) => {
        await expect
          .element(page.getByRole("radio", { exact: true, name: option.text }))
          .toBeDisabled();
      }),
    );

    getLessonPictures.mockResolvedValue([
      { image: inlineImage({ alt: numberedCheckContent.image.alt }), stepId: step.id },
    ]);

    await vi.advanceTimersByTimeAsync(PICTURE_POLL_MS);

    await expect
      .element(page.getByRole("img", { name: numberedCheckContent.image.alt }))
      .toBeVisible();

    await Promise.all(
      numberedCheckContent.options.map(async (option) => {
        await expect
          .element(page.getByRole("radio", { exact: true, name: option.text }))
          .toBeEnabled();
      }),
    );
  });

  it("keeps an opening guess's answer hidden until its numbered picture is drawn", async () => {
    const getLessonPictures = pollPictures();

    const step = contentStep("hook", {
      content: { ...playableStepContent.hook, image: numberedCheckContent.image },
      imagePending: true,
    });

    const lesson = buildLesson([step]);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { getLessonPictures }), lesson });

    const seeAnswer = page.getByRole("button", { name: /^See answer/u });
    const revealed = page.getByRole("status").filter({ hasText: "Here’s the answer" });

    await expect.element(seeAnswer).toBeDisabled();

    await press("Enter");

    await expect.element(revealed).not.toBeInTheDocument();

    getLessonPictures.mockResolvedValue([
      { image: inlineImage({ alt: numberedCheckContent.image.alt }), stepId: step.id },
    ]);

    await vi.advanceTimersByTimeAsync(PICTURE_POLL_MS);

    await expect
      .element(page.getByRole("img", { name: numberedCheckContent.image.alt }))
      .toBeVisible();

    await seeAnswer.click();

    await expect.element(revealed).toBeVisible();
  });

  it("leaves out numbered questions whose picture never came, and goes on", async () => {
    const lesson = buildLesson([numberedCheckStep({ drawn: false }), explanationStep(NEXT)]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText(NEXT.text)).toBeVisible();
    await expect.element(page.getByText(numberedCheckContent.question)).not.toBeInTheDocument();

    await press("ArrowLeft");

    await expect.element(page.getByText(NEXT.text)).toBeVisible();
  });
});
