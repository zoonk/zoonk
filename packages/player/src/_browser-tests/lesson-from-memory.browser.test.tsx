import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { sayIt } from "../_test-utils/say-it";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { spokenFromMemoryStep, teachingStep } from "../preview/preview-steps";

type GradeSpokenAnswer = NonNullable<LessonPlayerAdapters["gradeSpokenAnswer"]>;

const LINE = "How much is the rent?";

function openLesson() {
  allowMicrophone();
  const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>().mockResolvedValue({ status: "noSpeech" });
  const lesson = buildLesson([spokenFromMemoryStep(), teachingStep("summary")]);
  renderLessonPlayer({ adapters: buildAdapters(lesson, { gradeSpokenAnswer }), lesson });
  return gradeSpokenAnswer;
}

describe("a line said from memory", () => {
  it("covers the line until the learner asks to see it, and says with each recording whether they did", async () => {
    const gradeSpokenAnswer = openLesson();

    await expect.element(page.getByRole("heading", { name: "Quanto é o aluguel?" })).toBeVisible();

    await expect.element(page.getByText(LINE)).not.toBeInTheDocument();

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls[0]?.[0].usedHelp).toBe(false);

    await page.getByRole("button", { name: "Show the sentence" }).click();

    await expect.element(page.getByText(LINE)).toBeVisible();

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls[1]?.[0].usedHelp).toBe(true);
  });

  it("has a learner who can't talk build the line from its tiles", async () => {
    openLesson();
    await chooseScreenOption("I can’t talk now");

    const bank = page.getByRole("group", { name: "Word bank" });

    await expect.element(bank.getByRole("button", { name: /^rent/iu })).toBeVisible();
    await expect.element(bank.getByRole("button", { name: /^aluguel/iu })).not.toBeInTheDocument();

    await chooseScreenOption("I can talk now");

    await expect.element(page.getByRole("button", { name: "Show the sentence" })).toBeVisible();
  });
});
