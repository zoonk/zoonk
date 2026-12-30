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

/** The line's sound beside it, then the bar's. */
function sounds() {
  return page.getByRole("button", { name: /^(?:Play|Pause) pronunciation/u });
}

function openLesson() {
  allowMicrophone();
  const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>().mockResolvedValue({ status: "noSpeech" });

  const lesson = buildLesson([spokenFromMemoryStep(), teachingStep("summary")], {
    targetLanguage: "en",
  });

  renderLessonPlayer({ adapters: buildAdapters(lesson, { gradeSpokenAnswer }), lesson });
  return gradeSpokenAnswer;
}

describe("a line said from memory", () => {
  it("covers the line until the learner asks to see it, and says with each recording whether they did", async () => {
    const gradeSpokenAnswer = openLesson();
    const heardNothing = Promise.withResolvers<{ status: "noSpeech" }>();
    gradeSpokenAnswer.mockReturnValueOnce(heardNothing.promise);

    await expect.element(page.getByRole("heading", { name: "Quanto é o aluguel?" })).toBeVisible();

    await expect.element(page.getByText(LINE)).not.toBeInTheDocument();
    await expect.element(sounds()).not.toBeInTheDocument();

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls[0]?.[0].usedHelp).toBe(false);

    // Still covered while it's checked: silence leaves them to say it again.
    await expect.element(page.getByText(LINE)).not.toBeInTheDocument();

    heardNothing.resolve({ status: "noSpeech" });

    await page.getByRole("button", { name: "Show the sentence" }).click();

    await expect.element(page.getByText(LINE)).toBeVisible();
    await expect.element(sounds().nth(0)).toBeEnabled();
    await expect.element(sounds().nth(1)).toBeEnabled();

    // The microphone would take the line's own sound for the learner's voice.
    await page.getByRole("button", { name: "Record" }).click();

    await expect.element(sounds().nth(0)).toBeDisabled();
    await expect.element(sounds().nth(1)).toBeDisabled();

    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.poll(() => gradeSpokenAnswer.mock.calls[1]?.[0].usedHelp).toBe(true);
  });

  it("shows a missed line once, marked, over what we heard with its sound", async () => {
    allowMicrophone();

    const line = { language: "ja", romanization: "mōichido onegaishimasu" };
    const step = spokenFromMemoryStep();
    const targetText = "もういちど おねがいします";
    const content = { ...step.content, ...line, targetText };

    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>().mockResolvedValue({
      grade: {
        attemptId: crypto.randomUUID(),
        disputeId: null,
        explanation: null,
        isCorrect: false,
        score: 0.5,
        transcript: "ゆっくりお願いします",
        transcriptRomanization: "yukkuri onegaishimasu",
        words: [
          { heard: "yukkuri", status: "different", text: "もういちど" },
          { heard: null, status: "correct", text: "おねがいします" },
        ],
        wordsToPractice: [],
      },
      status: "graded",
    });

    const lesson = buildLesson([{ ...step, content }, teachingStep("summary")], {
      targetLanguage: "ja",
    });

    renderLessonPlayer({ adapters: buildAdapters(lesson, { gradeSpokenAnswer }), lesson });
    await sayIt();

    await expect.element(page.getByText("yukkuri onegaishimasu")).toBeVisible();

    const marked = [...document.querySelectorAll("ins")].filter((mark) => mark.checkVisibility());

    expect(marked.map((mark) => mark.textContent.replaceAll("\u2060", ""))).toStrictEqual([
      "もういちど",
    ]);

    await expect.element(page.getByText("mōichido onegaishimasu")).toBeVisible();
  });

  it("shows other right words over the lesson's line, unmarked", async () => {
    const gradeSpokenAnswer = openLesson();

    gradeSpokenAnswer.mockResolvedValue({
      grade: {
        attemptId: crypto.randomUUID(),
        disputeId: null,
        explanation: null,
        isCorrect: true,
        score: 1,
        transcript: "What does the rent cost?",
        words: [
          { heard: "What", status: "different", text: "How" },
          { heard: null, status: "correct", text: "rent?" },
        ],
        wordsToPractice: [],
      },
      status: "graded",
    });

    await sayIt();

    await expect.element(page.getByText("What does the rent cost?")).toBeVisible();
    await expect.element(page.getByText("Also correct:")).toBeVisible();
    await expect.element(page.getByText(LINE)).toBeVisible();

    expect([...document.querySelectorAll("ins")].some((mark) => mark.checkVisibility())).toBe(
      false,
    );
  });

  it("asks a missed one again at the end, built from tiles", async () => {
    const gradeSpokenAnswer = openLesson();

    gradeSpokenAnswer.mockResolvedValue({
      grade: {
        attemptId: crypto.randomUUID(),
        disputeId: null,
        explanation: null,
        isCorrect: false,
        score: 0.8,
        transcript: "How much is the tent?",
        words: [],
        wordsToPractice: [],
      },
      status: "graded",
    });

    await sayIt();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Again", { exact: true })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "Quanto é o aluguel?" })).toBeVisible();

    const bank = page.getByRole("group", { name: "Word bank" });

    await expect.element(bank.getByRole("button", { name: /^rent/iu })).toBeVisible();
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
