import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, teachingStep } from "../preview/preview-steps";

const WRITTEN = "The cloud maps where it's most likely to be.";
const SAMPLE = `Because we can't pin down where the electron is. ${WRITTEN}`;
const WHY = "You named the effect but not what causes it.";

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

function mainAction(name: RegExp) {
  return page.getByRole("button", { name });
}

/** A written answer that states one key point of two: enough for the bar's count and for Explain. */
function partRightCheck(): LessonPlayerAdapters["checkStep"] {
  return () =>
    Promise.resolve({
      result: {
        checked: true,
        correctAnswer: SAMPLE,
        corrections: [],
        expected: null,
        feedback: WHY,
        isCorrect: false,
        keyPoints: [
          { met: false, text: "We can't know the electron's exact position or path" },
          { met: true, text: "The cloud shows where it's likely to be found" },
        ],
        savedMistake: true,
        score: 0.5,
        spelling: null,
      },
      status: "checked",
    });
}

async function missWritten(props: Partial<Parameters<typeof renderLessonPlayer>[0]> = {}) {
  const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);

  const view = renderLessonPlayer({
    adapters: buildAdapters(lesson, { checkStep: partRightCheck() }),
    lesson,
    ...props,
  });

  await page
    .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
    .fill(WRITTEN);

  await mainAction(/^Check/u).click();

  await expect.element(verdict().getByText("Almost there")).toBeVisible();

  return view;
}

describe("a check's verdict in the bottom bar", () => {
  it("holds a built sentence's first miss behind Try again, then shows where the second went wrong", async () => {
    const lesson = buildLesson([languageStep("fillBlank"), teachingStep("summary")], {
      language: "pt",
      targetLanguage: "en",
    });

    renderLessonPlayer({ lesson });

    const bank = page.getByRole("group", { name: "Word bank" });
    await bank.getByRole("button", { name: /^orbit$/iu }).click();
    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();
    expect(verdict().element().querySelector("[data-slot='verdict-answer']")).toBeNull();
    await expect.element(verdict().getByText("cloud")).not.toBeInTheDocument();

    await mainAction(/^Try again/u).click();

    await expect.element(verdict()).not.toBeInTheDocument();

    await mainAction(/^Check/u).click();

    await expect.element(verdict().getByText("Not quite")).toBeVisible();
    await expect.element(verdict().getByRole("deletion")).toMatchTextContent(/^orbit$/u);
    await expect.element(verdict().getByRole("insertion")).toMatchTextContent(/^cloud$/u);
    await expect.element(mainAction(/^Continue/u)).toBeVisible();
  });

  it("opens Explain beside the lesson on a wide screen, where Escape closes it and leaves the lesson open", async () => {
    const { onExit } = await missWritten();

    const row = verdict().getByRole("button", { name: "Explain" });
    await row.click();

    const panel = page.getByRole("region", { name: "Explain" });

    await expect.element(panel.getByText("1 of 2 key points")).toBeVisible();
    await expect.element(verdict().getByText("Almost there")).toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect.element(panel).not.toBeInTheDocument();
    await expect.element(row).toHaveFocus();
    expect(onExit).not.toHaveBeenCalled();
  });

  it("keeps keyboard focus on the main action through a check, with Explain the next stop", async () => {
    const lesson = buildLesson([teachingStep("typedAnswer"), teachingStep("summary")]);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep: partRightCheck() }),
      lesson,
    });

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill(WRITTEN);

    const check = mainAction(/^Check/u).element();
    check.focus();
    await userEvent.keyboard("{Enter}");

    await expect.element(verdict().getByText("Almost there")).toBeVisible();
    await expect.element(mainAction(/^Continue/u)).toHaveFocus();

    await userEvent.keyboard("{Tab}");

    await expect.element(verdict().getByRole("button", { name: "Explain" })).toHaveFocus();
  });
});
