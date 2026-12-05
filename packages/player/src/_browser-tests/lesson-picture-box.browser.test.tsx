import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { heldPicture } from "../_test-utils/held-pictures";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep } from "../preview/preview-steps";

const PHONE = { height: 667, width: 375 };
const PICTURE_POLL_MS = 4000;

function picture({ alt, shape, url }: { alt: string; shape: "option" | "scene"; url: string }) {
  const height = 1024;
  return { alt, height, id: crypto.randomUUID(), url, width: shape === "scene" ? 1536 : height };
}

function imageOf(alt: string): HTMLImageElement {
  const image = document.querySelector(`img[alt="${alt}"]`);

  if (!(image instanceof HTMLImageElement)) {
    throw new TypeError(`No picture "${alt}"`);
  }

  return image;
}

function boxOf(element: Element) {
  const { height, top, width } = element.getBoundingClientRect();
  return { height, top, width };
}

function pollPictures() {
  vi.useFakeTimers({ shouldAdvanceTime: true });

  onTestFinished(() => {
    vi.useRealTimers();
  });

  return vi.fn<NonNullable<LessonPlayerAdapters["getLessonPictures"]>>().mockResolvedValue([]);
}

function topOf(text: string): number {
  return page.getByText(text).element().getBoundingClientRect().top;
}

describe("a drawn lesson picture", () => {
  it("keeps a check's answer and its setup in place when an optional picture arrives", async () => {
    await atViewport(PHONE, async () => {
      const getLessonPictures = pollPictures();
      const held = await heldPicture();
      const alt = "Two atoms sharing a pair of electrons";

      const step = contentStep("check", {
        content: { ...playableStepContent.check, image: { alt, prompt: alt } },
        imagePending: true,
      });

      const lesson = buildLesson([step]);

      renderLessonPlayer({ adapters: buildAdapters(lesson, { getLessonPictures }), lesson });

      await expect.element(page.getByText("Drawing the picture…")).toBeVisible();

      const drawing = boxOf(document.querySelector('[data-slot="media-pending"]') ?? document.body);
      const questionTop = topOf(step.content.question);
      const option = page.getByRole("radio", { name: step.content.options[0]?.text });
      await option.click();

      await expect.element(option).toBeChecked();

      getLessonPictures.mockResolvedValue([
        { image: picture({ alt, shape: "scene", url: held.url }), stepId: step.id },
      ]);

      await vi.advanceTimersByTimeAsync(PICTURE_POLL_MS);

      await expect.poll(() => document.querySelector(`img[alt="${alt}"]`)).not.toBeNull();

      expect(boxOf(imageOf(alt))).toStrictEqual(drawing);
      expect(topOf(step.content.question)).toBe(questionTop);
      await expect.element(option).toBeChecked();

      await page.getByRole("button", { name: /^Check/u }).click();

      await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeVisible();
    });
  });
});
