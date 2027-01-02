import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { expectCount } from "../_test-utils/activity-player";
import { verdictLine } from "../_test-utils/check-answers";
import {
  acceptedAnswerCheck,
  buildAdapters,
  renderLessonPlayer,
} from "../_test-utils/render-lesson-player";
import { shownText } from "../_test-utils/shown-text";
import { wavClip } from "../_test-utils/speech-clips";
import { type PlayableLanguageStep } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, teachingStep } from "../preview/preview-steps";

const SENTENCE = "How much is the rent?";
const RIGHT_TYPED = "It shows where the electron is likely to be";

function exactWord(word: string): RegExp {
  return new RegExp(`^${word.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`)}$`, "iu");
}

function matchCard(name: string) {
  return page.getByRole("button", { exact: true, name });
}

async function pickWords(words: string[]) {
  const bank = page.getByRole("group", { name: "Word bank" });

  for (const word of words) {
    // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
    await bank.getByRole("button", { name: exactWord(word) }).click();
  }
}

async function checkRightAndContinue() {
  await page.getByRole("button", { name: /^Check/u }).click();

  await expect.element(verdictLine("Correct!")).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();
}

function wordAudioUrl(word: string): string {
  return `https://audio.zoonk.test/${encodeURIComponent(word)}.mp3`;
}

function voiced(option: WordBankOption): WordBankOption {
  return { ...option, audioUrl: wordAudioUrl(option.word) };
}

function withWordAudio(step: PlayableLanguageStep): PlayableLanguageStep {
  return {
    ...step,
    exercise: { ...step.exercise, wordBankOptions: step.exercise.wordBankOptions.map(voiced) },
  };
}

function pronunciationButtons(state: "Pause" | "Play") {
  return page.getByRole("button", { name: `${state} pronunciation` });
}

function recordPlays(): string[] {
  const played: string[] = [];

  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    played.push(this.src);
    return Promise.resolve();
  });

  return played;
}

function letter({
  audioUrl,
  reading,
  symbol,
}: {
  audioUrl: string | null;
  reading: string;
  symbol: string;
}) {
  return languageStep("alphabet", {
    audioText: symbol,
    audioUrl,
    forms: [],
    pronunciation: `Como o ${reading} de casa.`,
    readingAid: reading,
    symbol,
  });
}

describe("language lesson screens", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps each copy of a repeated word in its own place across resume, add and remove", async () => {
    const original = languageStep("reading");
    const words = ["I", "know", "that", "that", "is", "true"];

    const options = words.map((word) => ({
      audioUrl: null,
      romanization: null,
      translation: null,
      word,
    }));

    const exercise = {
      ...original.exercise,
      sentence: original.exercise.sentence && {
        ...original.exercise.sentence,
        sentence: words.join(" "),
      },
      sentenceWordOptions: options,
      wordBankOptions: options,
    };

    const lesson = buildLesson([{ ...original, exercise }]);

    renderLessonPlayer({
      firstAnswer: { arrangedWords: words.slice(0, 3), kind: "reading" },
      lesson,
    });

    const bank = page.getByRole("group", { name: "Word bank" });
    const spare = bank.getByRole("button", { name: "that" });

    await expect.element(spare).toBeVisible();

    const second = spare.element();
    await spare.click();

    await expect.element(spare).not.toBeInTheDocument();

    await page.getByRole("button", { name: /Position 3: that/u }).click();

    await expect.element(spare).toBeEnabled();
    expect(spare.element()).not.toBe(second);
  });

  it("builds sentences from the word bank, fixes a blank that comes back at the end and writes a sentence", async () => {
    const writing = teachingStep("typedAnswer");

    const lesson = buildLesson(
      [
        languageStep("reading"),
        languageStep("listening"),
        languageStep("fillBlank"),
        writing,
        teachingStep("summary"),
      ],
      { language: "pt", targetLanguage: "en" },
    );

    const graded = buildAdapters(lesson).checkStep;
    const accepted = acceptedAnswerCheck(writing);

    renderLessonPlayer({
      adapters: buildAdapters(lesson, {
        checkStep: (input) =>
          input.answer.kind === "typedAnswer" ? accepted(input) : graded(input),
      }),
      lesson,
    });

    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();

    await pickWords(["How"]);

    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeEnabled();

    await pickWords(["much", "is", "the", "rent", "many"]);

    const answer = page.getByRole("group", { name: "Your answer" });
    await expectCount(answer.getByRole("button"), 6);
    await answer.getByRole("button", { name: "Position 6: many. Remove." }).click();
    await checkRightAndContinue();

    await expect.element(shownText(SENTENCE, { exact: true })).toBeVisible();

    await pickWords(["quanto", "é", "o", "aluguel"]);
    await checkRightAndContinue();

    await expect.element(shownText("The electron is drawn as a")).toBeVisible();

    await pickWords(["orbit"]);
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdictLine("Not quite")).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Try again/u })).toBeVisible();

    await page.getByRole("button", { name: "Blank 1: orbit. Incorrect." }).click();

    await expect.element(verdictLine("Not quite")).not.toBeInTheDocument();

    await expect
      .element(verdictLine("Change your answer, then check it again."))
      .toBeInTheDocument();

    await expect.element(page.getByRole("button", { name: /^Check/u })).toBeDisabled();

    await pickWords(["cloud"]);
    await page.getByRole("button", { name: /^Check/u }).click();

    const feedback = page.getByRole("region", { name: "Answer feedback" });

    await expect.element(feedback.getByText("Correct!")).toBeVisible();

    // A right answer says nothing more.
    await expect
      .element(feedback.getByText("The electron is described by a cloud of chances."))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await page
      .getByRole("textbox", { name: "In your own words: why is the electron drawn as a cloud?" })
      .fill(RIGHT_TYPED);

    await checkRightAndContinue();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Again", { exact: true })).toBeVisible();

    await pickWords(["cloud"]);
    await checkRightAndContinue();

    await expect.element(page.getByRole("heading", { name: "Lesson complete" })).toBeVisible();
  });

  it("says each word in the bank as it goes into the answer", async () => {
    const played = recordPlays();

    renderLessonPlayer({
      lesson: buildLesson([withWordAudio(languageStep("reading")), teachingStep("summary")], {
        language: "pt",
        targetLanguage: "en",
      }),
    });

    await pickWords(["How", "much"]);

    expect(played).toStrictEqual([wordAudioUrl("How"), wordAudioUrl("much")]);
  });

  it("waits on Continue while the board is played, then names a first wrong try in Explain", async () => {
    renderLessonPlayer({ lesson: buildLesson([languageStep("matchColumns")]) });
    const next = page.getByRole("button", { name: /^Continue/u });

    await expect.element(next).toBeDisabled();
    await expect.element(page.getByRole("button", { name: /^Check/u })).not.toBeInTheDocument();

    await matchCard("Electron").click();
    await matchCard("Positive charge").click();
    await matchCard("Negative charge").click();
    await matchCard("Proton").click();
    await matchCard("Positive charge").click();
    await matchCard("Neutron").click();
    await matchCard("No charge").click();

    await verdictLine("Not quite").getByRole("button", { name: "Explain" }).click();

    await expect
      .element(
        page
          .getByRole("dialog", { name: "Explain" })
          .getByText("Electron → Positive charge", { exact: true }),
      )
      .toBeVisible();

    await userEvent.keyboard("{Escape}");

    await expect
      .element(page.getByRole("button", { name: "Electron, matched with Negative charge" }))
      .toHaveAttribute("data-state", "missed");

    await expect
      .element(page.getByRole("button", { name: "Proton, matched with Positive charge" }))
      .toHaveAttribute("data-state", "right");

    await expect.element(next).toBeEnabled();
  });

  it("says a letter again slowly from beside it, and each control shows only the sound it started", async () => {
    const rates: number[] = [];

    vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
      this: HTMLMediaElement,
    ) {
      rates.push(this.playbackRate);
      return Promise.resolve();
    });

    renderLessonPlayer({
      lesson: buildLesson(
        [letter({ audioUrl: URL.createObjectURL(wavClip(1)), reading: "a", symbol: "あ" })],
        { language: "pt", targetLanguage: "ja" },
      ),
    });

    const card = page.getByRole("region", { name: "Alphabet: あ" });
    await expectCount(pronunciationButtons("Pause"), 2);

    await card.getByRole("button", { name: "Play slowly" }).click();

    await expect.element(card.getByRole("button", { exact: true, name: "Pause" })).toBeVisible();

    await expectCount(pronunciationButtons("Play"), 2);

    expect(rates.at(-1)).toBeLessThan(1);

    await card.getByRole("button", { exact: true, name: "Pause" }).click();

    await expect.element(card.getByRole("button", { name: "Play slowly" })).toBeVisible();

    await expectCount(pronunciationButtons("Play"), 2);
  });

  it("leaves both controls at rest when the browser blocks the sound, until the learner taps one", async () => {
    const play = vi
      .spyOn(HTMLMediaElement.prototype, "play")
      .mockRejectedValue(new DOMException("No gesture yet", "NotAllowedError"));

    renderLessonPlayer({
      lesson: buildLesson(
        [letter({ audioUrl: URL.createObjectURL(wavClip(1)), reading: "a", symbol: "あ" })],
        { language: "pt", targetLanguage: "ja" },
      ),
    });

    await expect.poll(() => play.mock.calls.length).toBeGreaterThan(0);

    await expectCount(pronunciationButtons("Play"), 2);

    play.mockResolvedValue();
    await pronunciationButtons("Play").last().click();
    await expectCount(pronunciationButtons("Pause"), 2);
  });
});
