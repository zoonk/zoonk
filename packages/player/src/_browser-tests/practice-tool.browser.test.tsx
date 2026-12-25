import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { practiceStep } from "../_test-utils/practice-steps";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";

const step = practiceStep("shortWriting");
const story = step.guide.turns[0]?.tell ?? "";

function button(name: string | RegExp) {
  return page.getByRole("button", { name });
}

/** From the tool to the story before it, and on to the tool again. */
async function goBackAndForth() {
  await button("Previous screen").click();

  await expect.element(page.getByText(story)).toBeVisible();

  await button(/^Continue/u).click();
}

describe("a practice that ends on its own tool", () => {
  it("goes back to the story from the tool, checked or not, and keeps what was written", async () => {
    renderLessonPlayer({ lesson: buildLesson([step]) });

    await expect.element(page.getByText(story)).toBeVisible();
    await expect.element(button("Previous screen")).toBeDisabled();

    await button(/^Continue/u).click();
    await page.getByRole("textbox").fill("The train was late, so I walked.");
    await goBackAndForth();

    await expect.element(page.getByRole("textbox")).toHaveValue("The train was late, so I walked.");

    await button(/^See result/u).click();

    await expect.element(button("Try again")).toBeVisible();

    await goBackAndForth();

    await expect.element(page.getByText("The train was late, so I walked.")).toBeVisible();
  });
});
