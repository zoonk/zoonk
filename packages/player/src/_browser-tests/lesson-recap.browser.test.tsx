import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { contentStep, explanationStep } from "../preview/preview-steps";

const RIGHT_OPTION = "Where the electron is most likely to be found";
const WRONG_OPTION = "The electron's exact path";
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

    await expect.element(aside().getByText("From the lesson")).toBeVisible();
    expect(markedText()).toBeNull();

    await answer(WRONG_OPTION, "Not quite");

    await expect.poll(markedText).toBe(MARKED);
    await expect.element(aside().getByText("A cloud, not a little ball")).toBeVisible();
  });

  it("recaps a missed question coming back at the end with the screen read before its place", async () => {
    const lesson = buildLesson([
      explanationStep(playableStepContent.explanation),
      question(),
      explanationStep({ text: "Where the cloud is densest, the electron is likeliest." }),
      question(),
    ]);

    renderLessonPlayer({ lesson });
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(WRONG_OPTION, "Not quite");
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await answer(RIGHT_OPTION, "Correct!");
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("radio", { name: WRONG_OPTION })).not.toBeChecked();
    await expect.element(aside().getByText("A cloud, not a little ball")).toBeVisible();
    await expect.element(aside().getByText("Where the cloud is densest")).not.toBeInTheDocument();
  });
});
