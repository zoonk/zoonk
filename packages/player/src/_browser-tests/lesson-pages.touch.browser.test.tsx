import { numberedCheckContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { atViewport } from "../_test-utils/browser-viewport";
import { choiceQuestion, openQuestionBlock } from "../_test-utils/question-block";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import {
  contentStep,
  languageStep,
  numberedCheckStep,
  teachingStep,
} from "../preview/preview-steps";

const ASKED = {
  options: ["Mend the pipes", "Build a reservoir"],
  question: "What does the text say is cheapest?",
};

const SHARED_TEXT = {
  count: 2,
  id: "set",
  kind: "text",
  listening: null,
  position: 0,
  source: null,
  text: "Mending pipes takes months, and the water saved is already clean.",
  title: "Fresh water",
  visual: null,
} as const;

describe("lesson pages on a touch screen", () => {
  it("keeps a picture opposite its question, answers and action bar in landscape", async () => {
    await atViewport({ height: 820, width: 1180 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([numberedCheckStep()]) });

      const picture = page.getByRole("img").first();
      const question = page.getByRole("heading", { name: numberedCheckContent.question });
      const option = page.getByRole("radio").first();

      await expect.element(option).toBeVisible();

      const main = page.getByRole("main").element();
      const middle = main.getBoundingClientRect().left + main.clientWidth / 2;

      expect(picture.element().getBoundingClientRect().right).toBeLessThanOrEqual(middle);
      expect(option.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);
      expect(question.element().getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);

      expect(question.element().getBoundingClientRect().bottom).toBeLessThanOrEqual(
        option.element().getBoundingClientRect().top,
      );

      const bar = page
        .getByRole("button", { name: /^Check/u })
        .element()
        .closest('[data-slot="bottom-bar"]');

      expect(bar?.getBoundingClientRect().left).toBeGreaterThanOrEqual(middle);
    });
  });

  it("keeps a question that is only a title right over its answers on a tablet", async () => {
    await atViewport({ height: 820, width: 1180 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([languageStep("translation")]) });

      const question = page.getByRole("heading", { name: "aluguel" });
      const option = page.getByRole("radio").first();

      await expect.element(option).toBeVisible();

      const title = question.element().getBoundingClientRect();
      const answer = option.element().getBoundingClientRect();

      expect(answer.top).toBeGreaterThanOrEqual(title.bottom);
      expect(answer.left).toBeLessThanOrEqual(title.left);
    });
  });

  it("keeps a text a set of questions shares opposite its question on a tablet", async () => {
    await atViewport({ height: 820, width: 1180 }, async () => {
      openQuestionBlock({ question: { ...choiceQuestion(ASKED), set: SHARED_TEXT } });

      const text = page.getByText(SHARED_TEXT.text);
      const question = page.getByRole("heading", { name: ASKED.question });

      await expect.element(text).toBeVisible();

      expect(text.element().getBoundingClientRect().right).toBeLessThanOrEqual(
        question.element().getBoundingClientRect().left,
      );
    });
  });

  it("runs a long text beside the answers' bar to the window's bottom, under a strip and with its source", async () => {
    const { image: _, ...content } = numberedCheckContent;
    const context = Array.from({ length: 40 }, (__, line) => `Line ${line} of the text.`);

    const step = {
      ...contentStep("check", {
        content: { ...content, context: context.join("\n\n") },
        marks: { example: null, icon: null, ideaIndex: 0, underline: null },
      }),
      citation: { kind: "notInMaterial" as const },
    };

    const summary = { ideas: [{ text: "Water is lost on the way." }], shape: "hub" as const };

    await atViewport({ height: 820, width: 900 }, async () => {
      renderLessonPlayer({ lesson: buildLesson([step], { summary }) });

      await expect.element(page.getByText("Line 0 of the text.")).toBeVisible();

      const text = page.getByText("Line 0 of the text.").element().closest(".question-reading");
      const main = page.getByRole("main").element();

      await expect
        .poll(() => Math.round(text?.getBoundingClientRect().bottom ?? 0))
        .toBe(globalThis.innerHeight);

      expect(main.scrollHeight).toBe(main.clientHeight);

      text?.scrollTo({ top: text.scrollHeight });

      await expect
        .element(page.elementLocator(text ?? main).getByText("Not in your material"))
        .toBeInViewport();
    });
  });

  it("says what a lost picture showed over the question about it", async () => {
    const { image, ...content } = numberedCheckContent;
    const lost = { alt: image.alt, prompt: image.prompt };

    renderLessonPlayer({
      lesson: buildLesson([contentStep("check", { content: { ...content, image: lost } })]),
    });

    await expect.element(page.getByText(image.alt)).toBeVisible();
  });

  it("keeps the recap in the open sidebar on a portrait tablet", async () => {
    await atViewport({ height: 1366, width: 1024 }, async () => {
      renderLessonPlayer({
        lesson: buildLesson([teachingStep("explanation"), teachingStep("check")]),
      });

      await page.getByRole("button", { name: /^Continue/u }).click();

      const aside = page.getByRole("complementary", { name: "Help with this screen" });

      await expect.element(aside.getByText("From the lesson")).toBeVisible();
      await expect.element(aside.getByText("A cloud, not a little ball")).toBeVisible();

      await expect
        .element(page.getByRole("button", { name: /From the lesson/u }))
        .not.toBeInTheDocument();
    });
  });
});
