import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import { choiceQuestion, openScreenBlock } from "../_test-utils/question-block";
import { runAnswer } from "../_test-utils/render-lesson-player";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { type BlockScreenActions } from "../lesson/block-screen";
import { type PlayableLibraryStep } from "../lesson/lesson-player-types";
import { CANT_LISTEN_TODAY, CANT_TALK_TODAY, setChosenToday } from "../lesson/use-today-choice";
import { languageStep, spokenAnswerStep, spokenSentenceStep } from "../preview/preview-steps";

const QUESTION = choiceQuestion({ options: ["Hi", "Bye"], question: "Which one greets?" });

type Asked = { itemId: string; step: PlayableLibraryStep };

function buildThenSay(): Asked[] {
  const built = languageStep("reading");
  const tiles = built.exercise.wordBankOptions;

  return [
    { itemId: "build", step: built },
    { itemId: "say", step: { ...spokenSentenceStep(), fromMemory: { tiles } } },
  ];
}

/** Unless told otherwise, a line to build, then one to say from memory. */
function screenBlock(actions: Partial<BlockScreenActions> = {}, asked = buildThenSay()) {
  const answer = vi.fn<BlockScreenActions["answer"]>(async ({ itemId }) => ({
    result: runAnswer({ stepId: itemId }).result,
    status: "answered",
  }));

  const opened = openScreenBlock({
    actions: { answer, record: async () => ({ status: "failed" }), refresh: vi.fn(), ...actions },
    questions: asked.map(({ itemId, step }) => ({
      ...QUESTION,
      itemId,
      screen: { language: "pt", lessonId: "lesson", level: "beginner", step, targetLanguage: "en" },
    })),
  });

  return { ...opened, answer };
}

async function buildTheLine() {
  const bank = page.getByRole("group", { name: "Word bank" });

  for (const word of [/^how$/iu, /^much$/iu, /^is$/iu, /^the$/iu, /^rent\??$/iu]) {
    // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
    await bank.getByRole("button", { name: word }).click();
  }

  await page.getByRole("button", { name: /^Check/u }).click();
}

async function goOn() {
  await page.getByRole("button", { name: /^Continue/u }).click();
}

async function recordTake() {
  await page.getByRole("button", { exact: true, name: "Record" }).click();
  await page.getByRole("button", { name: /^Stop/u }).click();
}

function getSegments() {
  return [...document.querySelectorAll<HTMLElement>("[data-segment]")].map(
    (segment) => segment.dataset.segment,
  );
}

describe("a block that plays its questions on lesson screens", () => {
  beforeEach(startTodayAtNoon);

  afterEach(() => {
    setChosenToday(CANT_LISTEN_TODAY, false);
    setChosenToday(CANT_TALK_TODAY, false);
    vi.restoreAllMocks();
  });

  it("answers each question on its screen, then finishes the block", async () => {
    allowMicrophone();

    const word = { heard: "tent", status: "different" as const, text: "rent?" };

    const { answer, finish } = screenBlock({
      record: async () => ({
        grade: {
          attemptId: crypto.randomUUID(),
          disputeId: null,
          explanation: null,
          isCorrect: false,
          score: 0.8,
          transcript: "How much is the tent?",
          words: [word],
          wordsToPractice: [],
        },
        status: "graded",
      }),
    });

    await expect.element(page.getByRole("progressbar", { name: "Question 1 of 2" })).toBeVisible();
    await expect.element(page.getByText("Which one greets?")).not.toBeInTheDocument();

    await buildTheLine();

    await expect.poll(() => getSegments()).toStrictEqual(["right", "ahead"]);

    await goOn();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: expect.objectContaining({ kind: "reading" }),
        itemId: "build",
      }),
    );

    await expect.element(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();

    await recordTake();

    await expect
      .element(page.getByRole("button", { name: "I said it right" }))
      .not.toBeInTheDocument();

    await goOn();

    await expect.poll(() => finish.mock.calls.length).toBe(1);
  });

  it("marks an answer nobody could check neither right nor wrong, and goes on", async () => {
    const { result } = runAnswer({ stepId: "build" });

    screenBlock({
      answer: async () => ({
        result: {
          ...result,
          checked: false,
          correctAnswer: "How much is the rent?",
          isCorrect: false,
        },
        status: "answered",
      }),
    });

    await buildTheLine();

    await expect.poll(() => getSegments()).toStrictEqual(["done", "ahead"]);
    await expect.element(page.getByText("Not checked this time")).toBeVisible();

    await goOn();

    await expect.poll(() => getSegments()).toStrictEqual(["done", "current"]);
  });

  it("lets a learner past their help limit build the line they were to say", async () => {
    allowMicrophone();

    const { answer } = screenBlock({
      record: async () => ({ period: "day", status: "limitReached", tier: "free" }),
    });

    await buildTheLine();
    await goOn();
    await recordTake();
    await buildTheLine();

    await expect
      .poll(() => answer.mock.lastCall?.[0])
      .toMatchObject({ answer: { kind: "reading" }, itemId: "say" });
  });

  it("shows a covered line when asked, and says so with whatever answers it", async () => {
    allowMicrophone();

    const record = vi.fn<BlockScreenActions["record"]>().mockResolvedValue({ status: "noSpeech" });
    const { answer } = screenBlock({ record });

    await buildTheLine();
    await goOn();
    await page.getByRole("button", { name: "Show the sentence" }).click();

    const sounds = page.getByRole("button", { name: /^(?:Play|Pause) pronunciation/u });

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();
    // Beside the line, and in the bar.
    await expect.element(sounds.nth(1)).toBeVisible();

    await recordTake();

    await expect.poll(() => record.mock.lastCall?.[0]).toMatchObject({ usedHelp: true });
    await expect.element(page.getByText("We couldn’t hear any words. Try again.")).toBeVisible();

    await chooseScreenOption("I can’t talk now");
    await buildTheLine();

    await expect
      .poll(() => answer.mock.lastCall?.[0])
      .toMatchObject({ itemId: "say", usedHelp: true });
  });

  it("asks the question itself when the learner can neither say nor hear its line", async () => {
    allowMicrophone();
    setChosenToday(CANT_LISTEN_TODAY, true);
    screenBlock({}, [{ itemId: "say", step: spokenAnswerStep() }]);

    await expect.element(page.getByRole("button", { exact: true, name: "Record" })).toBeVisible();

    await chooseScreenOption("I can’t talk now");

    await expect.element(page.getByText("Which one greets?")).toBeVisible();
    await expect.element(page.getByRole("radio", { name: "Hi" })).toBeVisible();
  });

  it("asks a dictation's question instead of showing its answer to who can't listen", async () => {
    setChosenToday(CANT_LISTEN_TODAY, true);
    const heard = languageStep("listening", {}, { sound: true });
    const { sentence } = heard.exercise;

    const step = {
      ...heard,
      exercise: { ...heard.exercise, sentence: sentence && { ...sentence, readsItself: true } },
    };

    screenBlock({}, [{ itemId: "hear", step }]);

    await expect.element(page.getByText("Which one greets?")).toBeVisible();
  });
});
