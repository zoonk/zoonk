import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

const WRONG_OPTION = "The electron's exact path";
const RESTS_ON = "It spreads out into a **cloud of possibilities**: a map of where it might be.";
const MARKED = "It spreads out into a cloud of possibilities: a map of where it might be.";

function aside() {
  return page.getByRole("complementary", { name: "Help with this screen" });
}

function markedText(): string | null {
  return (
    document.querySelector('[data-slot="lesson-recap-row"] mark, [data-slot="lesson-recap"] mark')
      ?.textContent ?? null
  );
}

function question(basis?: { position: number; quote: string }) {
  return contentStep("check", { content: { ...playableStepContent.check, basis: basis ?? null } });
}

async function answer(option: string, verdict: string) {
  await page.getByRole("radio", { name: option }).click();
  await page.getByRole("button", { name: /^Check/u }).click();

  await expect.element(page.getByRole("status").filter({ hasText: verdict })).toBeVisible();
}

describe("lesson recap", () => {
  it("marks the sentence a missed question rests on, and nothing before the answer", async () => {
    const lesson = buildLesson([
      explanationStep(playableStepContent.explanation),
      question({ position: 0, quote: RESTS_ON }),
    ]);

    renderLessonPlayer({ lesson });
    await page.getByRole("button", { name: /^Continue/u }).click();

    await page.getByRole("button", { name: /From the lesson/u }).click();

    await expect
      .poll(() => document.querySelector('[data-slot="lesson-recap-row"]')?.textContent)
      .toContain(MARKED);

    expect(markedText()).toBeNull();

    await answer(WRONG_OPTION, "Not quite");

    await expect.poll(markedText).toBe(MARKED);
    await expect.element(aside().getByText("A cloud, not a little ball")).toBeVisible();
  });
});
