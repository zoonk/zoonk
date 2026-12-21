import { type StudyAnswerOutcome } from "@zoonk/learn/session/session-types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import { choiceQuestion, openSayItBlock } from "../_test-utils/question-block";
import { chooseScreenOption } from "../_test-utils/screen-options";
import { wavClip } from "../_test-utils/speech-clips";
import { startTodayAtNoon } from "../_test-utils/today-at-noon";
import { type SayItActions } from "../lesson/say-it-step";
import { CANT_LISTEN_TODAY, CANT_TALK_TODAY, setChosenToday } from "../lesson/use-today-choice";
import { spokenSentenceStep } from "../preview/preview-steps";

const RIGHT: StudyAnswerOutcome = {
  feedback: {
    blank: false,
    correctAnswer: { selectedIndex: 0 },
    explanation: null,
    hyperdrive: { level: 0, streak: 1 },
    isCorrect: true,
    mistakeFixed: false,
    reinforcementLessons: null,
    savedToNotebook: false,
    transcript: null,
    trap: null,
    workedSteps: [],
  },
  status: "answered",
};

const CHECKED = {
  checked: true,
  correctAnswer: null,
  corrections: [],
  expected: null,
  feedback: null,
  isCorrect: true,
  keyPoints: null,
  savedMistake: false,
  score: null,
  spelling: null,
};

const asked = choiceQuestion({ options: ["Hi", "Bye"], question: "Which one greets?" });
const replaced = { ...asked, itemId: "replaced", question: "Which one says goodbye?" };

function sayItBlock(actions: Partial<SayItActions> = {}, questions = [asked, replaced]) {
  const step = spokenSentenceStep();

  const listen = vi.fn<SayItActions["listen"]>(async () => ({
    result: CHECKED,
    status: "answered",
  }));

  const record = vi.fn<SayItActions["record"]>(async () => ({ status: "failed" }));

  const opened = openSayItBlock({
    actions: { listen, record, refresh: vi.fn(), ...actions },
    onAnswer: async () => RIGHT,
    questions,
    sayIt: {
      answered: null,
      lesson: { language: "pt", lessonId: "lesson", level: "beginner", step, targetLanguage: "en" },
      replacesItemIds: ["replaced"],
    },
  });

  return { ...opened, listen, record, step };
}

async function answerTheQuestion() {
  await page.getByRole("radio", { name: "Hi" }).click();
  await page.getByRole("button", { name: /^Check/u }).click();
  await page.getByRole("button", { name: /^Continue/u }).click();
}

async function arrangeTheSentence() {
  const bank = page.getByRole("group", { name: "Word bank" });

  for (const word of [/^quanto$/iu, /^é$/iu, /^o$/iu, /^aluguel$/iu]) {
    // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
    await bank.getByRole("button", { name: word }).click();
  }

  await page.getByRole("button", { name: /^Check/u }).click();
}

describe("a say-it in a practice block", () => {
  beforeEach(startTodayAtNoon);

  afterEach(() => {
    setChosenToday(CANT_TALK_TODAY, false);
    setChosenToday(CANT_LISTEN_TODAY, false);
    vi.restoreAllMocks();
  });

  it("asks the sentence out loud in place of the question it replaces, then finishes the block", async () => {
    allowMicrophone();
    const { finish } = sayItBlock();

    await answerTheQuestion();

    await expect
      .element(page.getByRole("heading", { name: "How much is the rent?" }))
      .toBeVisible();

    await expect.element(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();
    await expect.element(page.getByRole("button", { exact: true, name: "Record" })).toBeVisible();
    await expect.element(page.getByText("Which one says goodbye?")).not.toBeInTheDocument();

    await chooseScreenOption("I can’t talk now");
    await arrangeTheSentence();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => finish.mock.calls.length).toBe(1);
  });

  it("asks the questions it replaced in its place when the learner can neither talk nor listen, keeping the answers so far", async () => {
    allowMicrophone();
    setChosenToday(CANT_LISTEN_TODAY, true);
    const { answer, finish } = sayItBlock({}, [replaced, asked]);

    await answerTheQuestion();
    await chooseScreenOption("I can’t talk now");

    await expect.element(page.getByText("Which one says goodbye?")).toBeVisible();
    await expect.element(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();

    await page.getByRole("radio", { name: "Bye" }).click();
    await page.getByRole("button", { name: /^Check/u }).click();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => finish.mock.calls.length).toBe(1);

    expect(answer.mock.calls.map(([input]) => input.itemId)).toStrictEqual([
      "question",
      "replaced",
    ]);
  });

  it("listens instead for a learner who can't talk today, saying why", async () => {
    setChosenToday(CANT_TALK_TODAY, true);
    const { listen, step } = sayItBlock();

    await answerTheQuestion();
    await arrangeTheSentence();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    expect(listen).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: expect.objectContaining({ kind: "listening" }),
        reason: "cantTalk",
        stepId: step.id,
      }),
    );
  });

  it("stops the local word on leaving a say-it and never offers a dispute", async () => {
    allowMicrophone();
    const start = vi.spyOn(AudioBufferSourceNode.prototype, "start");
    const stop = vi.spyOn(AudioBufferSourceNode.prototype, "stop");
    const word = { heard: "tent", status: "different" as const, text: "rent?" };

    const { finish } = sayItBlock({
      record: async ({ audio }) => {
        vi.spyOn(audio, "arrayBuffer").mockImplementation(() => wavClip(2).arrayBuffer());

        return {
          grade: {
            attemptId: crypto.randomUUID(),
            disputeId: null,
            explanation: null,
            isCorrect: false,
            score: 0.8,
            transcript: "How much is the tent?",
            words: [word],
            wordsToPractice: [
              {
                ...word,
                audioUrl: null,
                respelling: null,
                takeClip: { endMs: 1900, startMs: 400 },
                tip: null,
              },
            ],
          },
          status: "graded",
        };
      },
    });

    await answerTheQuestion();
    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();
    await page.getByRole("button", { name: "Your answer" }).click();

    await expect.poll(() => start.mock.calls).toContainEqual([0, 0.4, 1.5]);

    await expect
      .element(page.getByRole("button", { name: "I said it right" }))
      .not.toBeInTheDocument();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.poll(() => finish.mock.calls.length).toBe(1);

    await expect
      .poll(() => stop.mock.contexts)
      .toContain(start.mock.contexts.find((_, index) => start.mock.calls[index]?.length === 3));
  });

  it("turns into its listening screen when a spoken answer's check is refused", async () => {
    allowMicrophone();

    const { listen } = sayItBlock({
      record: vi.fn<SayItActions["record"]>(async () => ({
        period: "day",
        status: "limitReached",
        tier: "free",
      })),
    });

    await answerTheQuestion();
    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();
    await arrangeTheSentence();

    expect(listen).toHaveBeenCalledWith(expect.objectContaining({ reason: "helpRefused" }));
  });
});
