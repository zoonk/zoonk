import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import {
  numberedCheckContent,
  playableStepContent,
} from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { expectAccessibleScreen } from "../_test-utils/accessibility";
import { press } from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import {
  activityStep,
  contentStep,
  explanationStep,
  inlineImage,
  numberedCheckStep,
} from "../preview/preview-steps";

const heart = activityContentFixtures.labeledDiagram;
const OVARY = numberedCheckContent.options.find((option) => option.isCorrect);
const PICTURE_POLL_MS = 4000;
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
    vi.useFakeTimers({ shouldAdvanceTime: true });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const step = numberedCheckStep({ drawn: false, imagePending: true });
    const lesson = buildLesson([step]);

    const getLessonPictures = vi
      .fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>()
      .mockResolvedValue([]);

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
    vi.useFakeTimers({ shouldAdvanceTime: true });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const step = contentStep("hook", {
      content: { ...playableStepContent.hook, image: numberedCheckContent.image },
      imagePending: true,
    });

    const lesson = buildLesson([step]);

    const getLessonPictures = vi
      .fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>()
      .mockResolvedValue([]);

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

  it("waits for a labeled diagram's numbered picture before taking labels", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });

    onTestFinished(() => {
      vi.useRealTimers();
    });

    const step = activityStep({ content: heart, image: null, imagePending: true });
    const lesson = buildLesson([step]);
    const firstSpot = page.getByRole("button", { exact: true, name: "Put Right atrium on spot 1" });
    const labeled = page.getByRole("button", { name: "Spot 1: Right atrium" });

    const getLessonPictures = vi
      .fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>()
      .mockResolvedValue([]);

    renderLessonPlayer({ adapters: buildAdapters(lesson, { getLessonPictures }), lesson });

    await expect
      .element(page.getByRole("status").filter({ hasText: "Drawing the picture…" }))
      .toBeVisible();

    await expect.element(page.getByText(heart.fields.picture.alt)).toBeVisible();
    await expect.element(firstSpot).toBeDisabled();

    getLessonPictures.mockResolvedValue([
      { image: inlineImage({ alt: heart.fields.picture.alt }), stepId: step.id },
    ]);

    await vi.advanceTimersByTimeAsync(PICTURE_POLL_MS);

    await expect.element(page.getByRole("img", { name: heart.fields.picture.alt })).toBeVisible();

    await firstSpot.click();

    await expect.element(labeled).toBeVisible();
  });

  it.each([
    ["Left atrium", "Right atrium", "The picture faces you"],
    ["Right atrium", "Pulmonary valve", "The left atrium receives blood"],
  ])("explains the missed atrium for %s followed by %s", async (first, second, reason) => {
    const step = activityStep({
      content: {
        ...heart,
        check: {
          explanation:
            "The right atrium is the upper chamber on your left as you look at the heart from the front. The left atrium receives blood from the lungs and sits above the left ventricle.",
          kind: "interaction",
        },
        fields: { ...heart.fields, parts: heart.fields.parts.slice(0, 2) },
      },
    });

    renderLessonPlayer({ lesson: buildLesson([step]) });

    await page.getByRole("button", { name: `Put ${first} on spot 1` }).click();
    await page.getByRole("button", { name: `Put ${second} on spot 2` }).click();
    await page.getByRole("button", { name: /^Check/u }).click();

    const verdict = page.getByRole("region", { name: "Answer feedback" });

    await expect.element(verdict.getByText(reason)).toBeVisible();
  });

  it("leaves out numbered questions whose picture never came, and goes on", async () => {
    const diagram = activityStep({ content: heart, image: null });

    const lesson = buildLesson([
      diagram,
      numberedCheckStep({ drawn: false }),
      explanationStep(NEXT),
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText(NEXT.text)).toBeVisible();
    await expect.element(page.getByText(numberedCheckContent.question)).not.toBeInTheDocument();

    await press("ArrowLeft");

    await expect.element(page.getByText(NEXT.text)).toBeVisible();
  });
});
