import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { WRONG_OPTION, answer } from "../_test-utils/check-answers";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

const RESTS_ON = "It spreads out into a **cloud of possibilities**: a map of where it might be.";
const MARKED = "It spreads out into a cloud of possibilities: a map of where it might be.";

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function markedText(): string | null {
  return aside().element().querySelector("mark")?.textContent ?? null;
}

function question(basis?: { position: number; quote: string }) {
  return contentStep("check", { content: { ...playableStepContent.check, basis: basis ?? null } });
}

describe("lesson recap", () => {
  it("marks the sentence a missed question rests on, and nothing before the answer", async () => {
    const lesson = buildLesson([
      explanationStep(playableStepContent.explanation),
      question({ position: 0, quote: RESTS_ON }),
    ]);

    renderLessonPlayer({ lesson });
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(aside().getByText("From the lesson")).toBeVisible();
    expect(markedText()).toBeNull();

    await answer(WRONG_OPTION, "Not quite");

    await expect.poll(markedText).toBe(MARKED);
    await expect.element(aside().getByText("A cloud, not a little ball")).toBeVisible();
  });

  it("keeps a language tip's lines away until the question that asks for them is answered", async () => {
    const lesson = buildLesson([
      explanationStep({
        text: "Kafu, molim vas",
        tip: {
          language: "sr",
          steps: [
            {
              parts: [{ text: "Kafu, molim vas" }],
              text: "Add “molim vas” to an order.",
              translation: "A coffee, please",
            },
          ],
        },
        title: "Ordering politely",
      }),
      question(),
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText("Kafu, molim vas")).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("radio").first()).toBeVisible();
    await expect.element(aside().getByText("Kafu, molim vas")).not.toBeInTheDocument();

    await answer(WRONG_OPTION, "Not quite");

    await expect.element(aside().getByText("Kafu, molim vas")).toBeVisible();
  });
});
