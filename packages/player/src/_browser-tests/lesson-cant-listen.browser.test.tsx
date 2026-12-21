import {
  type PlayableLanguageStep,
  type PlayableSpokenAnswerStep,
} from "@zoonk/core/lesson-player/playable-lesson";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { chooseScreenOption, openScreenOptions } from "../_test-utils/screen-options";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { type PlayableLibraryStep } from "../lesson/lesson-player-types";
import { CANT_LISTEN_TODAY, setChosenToday } from "../lesson/use-today-choice";
import { buildLesson } from "../preview/preview-lesson";
import { languageStep, spokenAnswerStep, teachingStep } from "../preview/preview-steps";

function withSentenceAudio(exercise: SerializedStep): SerializedStep {
  if (!exercise.sentence) {
    throw new Error("The listening step has no sentence");
  }

  return {
    ...exercise,
    sentence: { ...exercise.sentence, audioUrl: "https://audio.zoonk.test/sentence.mp3" },
  };
}

function listeningStep(): PlayableLanguageStep {
  const step = languageStep("listening");
  return { ...step, exercise: withSentenceAudio(step.exercise) };
}

function spokenStepWithListening() {
  return {
    ...spokenAnswerStep(),
    listening: withSentenceAudio(languageStep("listening").exercise),
  } satisfies PlayableSpokenAnswerStep;
}

function countPlays() {
  const plays = vi.fn();

  vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(function play(
    this: HTMLMediaElement,
  ) {
    plays();
    setTimeout(() => this.dispatchEvent(new Event("ended")), 0);
    return Promise.resolve();
  });

  return plays;
}

function openLesson(step: PlayableLibraryStep) {
  const lesson = buildLesson([step, teachingStep("summary")]);
  const adapters = buildAdapters(lesson, { gradeSpokenAnswer: vi.fn() });
  return renderLessonPlayer({ adapters, lesson });
}

describe("a learner who can't listen now", () => {
  beforeEach(startTodayAtNoon);

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("moves past a sentence that is its own answer instead of showing it", async () => {
    countPlays();
    const step = listeningStep();
    const sentence = step.exercise.sentence;

    if (!sentence) {
      throw new Error("The listening step has no sentence");
    }

    openLesson({
      ...step,
      exercise: {
        ...step.exercise,
        sentence: { ...sentence, readsItself: true, translation: sentence.sentence },
      },
    });

    await chooseScreenOption("I can’t listen now");

    await expect.element(page.getByText("What do you hear?")).not.toBeInTheDocument();
    await expect.element(page.getByText("How much is the rent?")).not.toBeInTheDocument();
  });

  it("reads a listening sentence instead of hearing it, for the rest of the day", async () => {
    const plays = countPlays();
    const first = openLesson(listeningStep());

    await expect.element(page.getByText("What do you hear?")).toBeVisible();
    await expect.poll(() => plays.mock.calls.length).toBeGreaterThan(0);

    await chooseScreenOption("I can’t listen now");

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();
    await expect.element(page.getByText("What do you hear?")).not.toBeInTheDocument();
    await expect.element(page.getByRole("group", { name: "Word bank" })).toBeVisible();

    first.unmount();
    const playedBefore = plays.mock.calls.length;
    openLesson(listeningStep());

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();
    expect(plays).toHaveBeenCalledTimes(playedBefore);

    await chooseScreenOption("I can listen now");

    await expect.element(page.getByText("What do you hear?")).toBeVisible();
    await expect.poll(() => plays.mock.calls.length).toBeGreaterThan(playedBefore);
  });

  it("keeps the sentence and the placed translation while both speaking and listening are off", async () => {
    const plays = countPlays();
    const step = spokenStepWithListening();

    openLesson({
      ...step,
      listening: {
        ...step.listening,
        wordBankOptions: step.listening.wordBankOptions.map((option) => ({
          ...option,
          audioUrl: "https://audio.zoonk.test/word.mp3",
        })),
      },
    });

    await chooseScreenOption("I can’t talk now");
    const bank = page.getByRole("group", { name: "Word bank" });
    await bank.getByRole("button", { name: /^quanto$/iu }).click();

    await chooseScreenOption("I can’t listen now");

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();
    await expect.element(page.getByRole("button", { name: /Position 1: quanto/iu })).toBeVisible();

    plays.mockClear();
    await bank.getByRole("button", { name: /^é$/iu }).click();

    expect(plays).not.toHaveBeenCalled();

    await chooseScreenOption("I can listen now");

    await expect.element(page.getByText("What do you hear?")).toBeVisible();

    await openScreenOptions();

    await expect
      .element(page.getByRole("menuitem", { name: "I can talk now" }))
      .not.toBeInTheDocument();
  });

  it("keeps a spoken step answered by listening quiet when the learner comes back after turning listening off", async () => {
    const plays = countPlays();
    openLesson(spokenStepWithListening());

    await chooseScreenOption("I can’t talk now");
    const bank = page.getByRole("group", { name: "Word bank" });

    for (const word of [/^quanto$/iu, /^é$/iu, /^o$/iu, /^aluguel$/iu]) {
      // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
      await bank.getByRole("button", { name: word }).click();
    }

    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    setChosenToday(CANT_LISTEN_TODAY, true);
    const playedBefore = plays.mock.calls.length;
    await page.getByRole("button", { name: "Previous screen" }).click();

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();
    expect(plays).toHaveBeenCalledTimes(playedBefore);
  });
});
