import {
  grammarTipText,
  toStoredGrammarTip,
} from "@zoonk/core/library/language/_utils/grammar-tip";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { WRONG_OPTION, answer } from "../_test-utils/check-answers";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

const tip = toStoredGrammarTip({
  language: "en",
  tip: {
    steps: [
      {
        marks: ["Could you"],
        mistake: null,
        romanization: null,
        sentence: "Could you repeat the question?",
        text: "Comece o pedido com “Could you”",
        translation: "Você poderia repetir a pergunta?",
      },
      {
        marks: [],
        mistake: "Could you to help me?",
        romanization: null,
        sentence: "Could you help me?",
        text: "Não coloque “to” antes do verbo",
        translation: "Você poderia me ajudar?",
      },
    ],
    title: "Pedir algo com educação",
  },
});

const STEP_LINE = "Comece o pedido com “Could you”";

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function shownText(): string {
  return document.body.textContent ?? "";
}

describe("lesson grammar tip", () => {
  it("draws a tip's steps on its screen, then beside its question only once that's answered, never its text list", async () => {
    const lesson = buildLesson(
      [
        explanationStep({ text: grammarTipText(tip), tip, title: "Pedir algo com educação" }),
        contentStep("check", { content: { ...playableStepContent.check, basis: null } }),
      ],
      { targetLanguage: "en" },
    );

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText(STEP_LINE)).toBeVisible();

    const sentence = document.querySelector('[data-slot="underline"]');

    expect(sentence?.textContent).toBe("Could you");
    expect(sentence?.closest("[lang]")?.getAttribute("lang")).toBe("en");
    expect(shownText()).toContain("WrongCould you to help me?");
    expect(shownText()).toContain("Correct versionCould you help me?");
    expect(shownText()).not.toContain("✗");

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("radio").first()).toBeVisible();
    await expect.element(aside().getByText(STEP_LINE)).not.toBeInTheDocument();

    await answer(WRONG_OPTION, "Not quite");

    await expect.element(aside().getByText(STEP_LINE)).toBeVisible();
    expect(aside().element().textContent).not.toContain("✗");
  });
});
