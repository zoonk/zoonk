import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import { press } from "../_test-utils/activity-player";
import { buildAdapters, renderLessonPlayer, startedRun } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { teachingStep } from "../preview/preview-steps";

const QUESTION = 'What does the electron "cloud" show?';
const RIGHT_OPTION = "Where the electron is most likely to be found";
const WRONG_OPTION = "The electron's exact path";

function verdict(text: string) {
  return page.getByRole("status").filter({ hasText: text });
}

async function answer(option: string, expected: string, button = /^Check/u) {
  await page.getByRole("radio", { name: option }).click();
  await page.getByRole("button", { name: button }).click();

  await expect.element(verdict(expected)).toBeVisible();
}

async function next(label = /^Continue/u) {
  await page.getByRole("button", { name: label }).click();
}

describe("lesson feedback", () => {
  it("shows Hyperdrive quietly from three right answers in a row, counting the session's streak", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("check"),
      teachingStep("check"),
    ]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        startLesson: () =>
          Promise.resolve(startedRun({ hyperdrive: { knownStepIds: [], streak: 1 } })),
      }),
      lesson,
    });

    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(page.getByText("2 right in a row")).not.toBeInTheDocument();

    await next();
    await answer(RIGHT_OPTION, "Correct!");

    await expect.element(page.getByText("3 right in a row")).toBeVisible();

    await next();
    await answer(WRONG_OPTION, "Not quite");

    await expect.element(page.getByText(/in a row/u)).not.toBeInTheDocument();
  });

  it('keeps "I already know this" in the menu and brings a missed check back at the end', async () => {
    const lesson = buildLesson([
      teachingStep("explanation"),
      teachingStep("check"),
      teachingStep("summary"),
    ]);

    renderLessonPlayer({ lesson });

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "I already know this" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: "Screen options" }).click();
    await page.getByRole("menuitem", { name: "I already know this" }).click();

    await expect.element(page.getByText("Quick check · 1 of 1")).toBeVisible();

    await answer(WRONG_OPTION, "Not quite");
    await next();

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();
    await expect.element(page.getByText("Let's go through it together")).not.toBeInTheDocument();

    await next();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await next();

    await expect.element(page.getByText(QUESTION)).toBeVisible();
    await expect.element(page.getByText("Quick check", { exact: false })).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { name: "Explain first" }))
      .not.toBeInTheDocument();

    await answer(RIGHT_OPTION, "Correct!");
    await next();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });

  it("goes back from a result to earlier screens, an answered question read-only", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    renderLessonPlayer({ lesson });

    await answer(WRONG_OPTION, "Not quite");
    await next();
    await next();
    await answer(RIGHT_OPTION, "Correct!");

    const previous = page.getByRole("button", { name: "Previous screen" });
    await previous.click();

    await expect.element(page.getByText("A cloud, not a little ball")).toBeVisible();

    await previous.click();

    await expect.element(verdict("Not quite")).toBeVisible();
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");

    const wrong = page.getByRole("radio", { name: WRONG_OPTION });

    await expect.element(wrong).toHaveAttribute("data-result", "wrong");
    await expect.element(wrong).toBeDisabled();

    await expect
      .element(page.getByRole("radio", { name: RIGHT_OPTION }))
      .toMatchTextContent(/Correct/u);

    await next();
    await next();

    await expect.element(verdict("Correct!")).toBeVisible();
    await expect.element(page.getByRole("radio", { name: RIGHT_OPTION })).toBeDisabled();
  });

  it("goes back from a question that came back to its first attempt, then asks it again", async () => {
    const lesson = buildLesson([
      teachingStep("check"),
      teachingStep("explanation"),
      teachingStep("check"),
    ]);

    renderLessonPlayer({ lesson });

    await answer(WRONG_OPTION, "Not quite");
    await next();
    await next();
    await answer(RIGHT_OPTION, "Correct!");
    await next();

    const wrong = page.getByRole("radio", { name: WRONG_OPTION });

    await expect.element(wrong).toBeEnabled();

    const previous = page.getByRole("button", { name: "Previous screen" });
    await previous.click();
    await previous.click();
    await previous.click();

    await expect.element(verdict("Not quite")).toBeVisible();
    await expect.element(wrong).toHaveAttribute("data-result", "wrong");
    await expect.element(wrong).toBeDisabled();

    await next();
    await next();
    await next();

    await expect.element(wrong).toBeEnabled();
    await expect.element(wrong).not.toHaveAttribute("data-result");
    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeVisible();
  });

  it('keeps the keyboard in the lesson after "Explain first" turns the screen', async () => {
    const lesson = buildLesson([teachingStep("check"), teachingStep("explanation")]);
    renderLessonPlayer({ lesson });

    await page.getByRole("button", { name: "Explain first" }).click();

    await expect.element(page.getByText(QUESTION)).not.toBeVisible();

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

    await press("Enter");

    await expect.element(page.getByText(QUESTION)).toBeVisible();
  });
});
