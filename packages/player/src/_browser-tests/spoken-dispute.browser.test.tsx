import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type PronunciationRoundActions } from "@zoonk/learn/language/pronunciation/pronunciation-review-screen";
import {
  type SpokenDisputeOutcome,
  type SpokenTakeRequests,
} from "@zoonk/learn/speech/spoken-dispute";
import { afterEach, assert, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import {
  type Actions,
  ROUND_ID,
  openPractice,
  practiceEntries,
  practiceFeedback,
} from "../_test-utils/mistake-practice";
import {
  buildAdapters,
  renderLessonPlayer,
  runAnswer,
  startedRun,
} from "../_test-utils/render-lesson-player";
import { renderSayItAgain, stillTake } from "../_test-utils/say-it-again";
import { PLAY_TIMEOUT, recordPlayedClips, speechClips, wavClip } from "../_test-utils/speech-clips";
import { verdict as answerFeedback, verdictRisen } from "../_test-utils/verdict-band";
import { type LessonPlayerAdapters } from "../lesson/lesson-player-types";
import { buildLesson } from "../preview/preview-lesson";
import { spokenAnswerStep, teachingStep } from "../preview/preview-steps";

type GradeSpokenAnswer = NonNullable<LessonPlayerAdapters["gradeSpokenAnswer"]>;

const TARGET = "The electron is a cloud";
const REASON = "End “cloud” with a clear “d”.";

function wrongGrade(disputeId: string | null): SpokenAnswerGrade {
  return {
    attemptId: disputeId ?? crypto.randomUUID(),
    disputeId,
    explanation: REASON,
    isCorrect: false,
    score: 0.8,
    transcript: "The electron is a crowd",
    words: TARGET.split(" ").map((text) =>
      text === "cloud"
        ? { heard: "crowd", status: "different" as const, text }
        : { heard: null, status: "correct" as const, text },
    ),
    wordsToPractice: [],
  };
}

/** A notebook replay's answer to a wrong take held open for a dispute. */
function missedReplay(grade: SpokenAnswerGrade) {
  return {
    ...practiceFeedback(false),
    answerId: grade.disputeId ?? grade.attemptId,
    lessonResult: {
      checked: true,
      correctAnswer: TARGET,
      corrections: [],
      expected: null,
      feedback: REASON,
      isCorrect: false,
      keyPoints: null,
      savedMistake: false,
      score: grade.score,
      spelling: null,
    },
  };
}

function spokenTakes(dispute: SpokenTakeRequests["dispute"]) {
  return {
    dispute: vi.fn(dispute),
    sendRecording: vi.fn<SpokenTakeRequests["sendRecording"]>(async () => "stored"),
  };
}

function verdict(word: string) {
  return answerFeedback().filter({ hasText: word });
}

function iSaidItRight() {
  return page.getByRole("button", { name: "I said it right" });
}

async function pressISaidItRight() {
  await expect.element(iSaidItRight()).toBeVisible();

  await verdictRisen();
  await iSaidItRight().click();
}

const FAILED_NOTE =
  "We couldn’t take this answer back. Wait a moment and try “I said it right” again.";

const COUNTED_NOTE = "This answer already counted as a mistake.";

/** What the bar says over itself, which a screen reader hears as it appears. */
function barNote() {
  return document.querySelector("[data-slot='bottom-bar-note']")?.textContent ?? "";
}

function segments() {
  return [...document.querySelectorAll<HTMLElement>("[data-segment]")].map(
    (segment) => segment.dataset.segment,
  );
}

async function sayIt(record = "Record") {
  await page.getByRole("button", { exact: true, name: record }).click();
  await page.getByRole("button", { name: /^Stop/u }).click();
}

function openSpokenLesson(adapters: Partial<LessonPlayerAdapters>, voice = speechClips()) {
  const lesson = buildLesson([spokenAnswerStep(), teachingStep("summary")]);
  const built = buildAdapters(lesson, adapters);
  renderLessonPlayer({ adapters: built, lesson, voice });
  return built;
}

describe("a wrong spoken verdict the learner says they said right", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("compares only the marked interval and cancels a pending replay when the take goes away", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const grade = wrongGrade(takeId);
    const takes = spokenTakes(async () => ({ recording: "wanted", status: "disputed" }));
    const played = recordPlayedClips();
    const source = vi.spyOn(AudioBufferSourceNode.prototype, "start");
    const audio = wavClip(1);
    const pending = Promise.withResolvers<ArrayBuffer>();

    grade.wordsToPractice = [
      {
        audioUrl: null,
        heard: "crowd",
        respelling: null,
        status: "different",
        takeClip: { endMs: 500, startMs: 300 },
        text: "cloud",
        tip: null,
      },
    ];

    openSpokenLesson({
      gradeSpokenAnswer: async ({ audio: take }) => {
        vi.spyOn(take, "arrayBuffer")
          .mockImplementationOnce(() => audio.arrayBuffer())
          .mockImplementationOnce(() => pending.promise);

        return { grade, status: "graded" };
      },
      spokenTakes: takes,
    });

    await sayIt();

    const replay = page.getByRole("button", { name: "Your answer" });

    await expect.element(replay).toBeVisible();

    const word = page.getByRole("button", { name: /cloud/iu });
    await word.click();

    await expect.poll(() => source.mock.calls).toContainEqual([0, 0.3, 0.2]);

    await expect
      .poll(() => played.map(({ rate }) => rate), { timeout: PLAY_TIMEOUT })
      .toEqual([1, 0.7]);

    await replay.click();
    await pressISaidItRight();

    await expect.element(replay).not.toBeInTheDocument();

    pending.resolve(await audio.arrayBuffer());

    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => resolve());
    });

    expect(source.mock.calls.filter((call) => call.length === 3)).toHaveLength(1);
    expect(takes.sendRecording).not.toHaveBeenCalled();
  });

  it("says a word's sound didn't play and plays it on Try again", async () => {
    allowMicrophone();
    const grade = wrongGrade(null);
    const played = recordPlayedClips();
    const voice = speechClips().mockResolvedValueOnce({ limit: null, status: "failed" });

    grade.wordsToPractice = [
      {
        audioUrl: null,
        heard: "crowd",
        respelling: null,
        status: "different",
        text: "cloud",
        tip: null,
      },
    ];

    openSpokenLesson({ gradeSpokenAnswer: async () => ({ grade, status: "graded" }) }, voice);

    await sayIt();
    await page.getByRole("button", { name: "Slowly" }).click();

    await expect.element(page.getByText("The audio didn’t play.")).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.poll(() => played.map(({ rate }) => rate)).toEqual([0.7]);
    await expect.element(page.getByText("The audio didn’t play.")).not.toBeInTheDocument();
  });

  it("stops counting in a lesson, then sends the same take the learner recorded", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const takes = spokenTakes(() => answer.promise);

    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>(async () => ({
      grade: wrongGrade(takeId),
      status: "graded",
    }));

    openSpokenLesson({ gradeSpokenAnswer, spokenTakes: takes });
    await sayIt();

    await expect.element(verdict("Almost there")).toBeVisible();
    await expect.element(page.getByText(REASON)).toBeVisible();
    expect(segments()[0]).toBe("almost");

    (iSaidItRight().element() as HTMLButtonElement).focus();
    await userEvent.keyboard("{Enter}");

    await expect.element(iSaidItRight()).toHaveAttribute("aria-busy", "true");
    expect(takes.dispute).toHaveBeenCalledExactlyOnceWith(takeId);

    answer.resolve({ recording: "wanted", status: "disputed" });

    await expect.element(verdict("Not counted")).toBeVisible();
    await expect.element(page.getByText(REASON)).not.toBeInTheDocument();
    await expect.element(page.getByText("What we heard")).not.toBeInTheDocument();
    expect(segments()[0]).toBe("done");

    // Read once, from focus: its line is out of the bar's live region.
    const notCounted = page.getByRole("heading", { name: "Not counted" });

    await expect.element(notCounted).toHaveFocus();
    expect(notCounted.element().closest("[aria-live]")?.getAttribute("aria-live")).toBe("off");

    const send = page.getByRole("button", { name: "Send recording" });
    await userEvent.tab();

    await expect.element(send).toHaveFocus();

    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByText("Recording sent")).toBeVisible();
    await expect.element(page.getByRole("button", { name: /^Continue/u })).toHaveFocus();

    expect(takes.sendRecording).toHaveBeenCalledExactlyOnceWith({
      audio: gradeSpokenAnswer.mock.calls[0]?.[0].audio,
      takeId,
    });
  });

  it("marks the word that turned the line around, since every word of the line was said", async () => {
    allowMicrophone();

    const grade: SpokenAnswerGrade = {
      ...wrongGrade(null),
      transcript: "The electron is not a cloud",
      words: TARGET.split(" ").map((text) => ({ heard: null, status: "correct", text })),
    };

    openSpokenLesson({ gradeSpokenAnswer: async () => ({ grade, status: "graded" }) });
    await sayIt();

    // The bar says the same for a screen reader alone.
    await expect
      .poll(() => document.querySelector('[data-slot="lesson-spoken-words"] del')?.textContent)
      .toBe("not");
  });

  it("says so when the request fails, giving the action back, and when the take already counted, keeping its verdict", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();

    const takes = spokenTakes(
      vi
        .fn<SpokenTakeRequests["dispute"]>()
        .mockResolvedValueOnce({ status: "failed" })
        .mockResolvedValueOnce({ status: "counted" }),
    );

    openSpokenLesson({
      gradeSpokenAnswer: async () => ({ grade: wrongGrade(takeId), status: "graded" }),
      spokenTakes: takes,
    });

    await sayIt();

    expect(barNote()).toBe("");

    await pressISaidItRight();

    await expect.poll(barNote).toBe(FAILED_NOTE);
    await expect.element(iSaidItRight()).not.toHaveAttribute("aria-busy");

    await pressISaidItRight();

    await expect.poll(barNote).toBe(COUNTED_NOTE);
    await expect.element(iSaidItRight()).not.toBeInTheDocument();
    await expect.element(verdict("Almost there")).toBeVisible();
    await expect.element(page.getByText("What we heard")).toBeVisible();
    await expect.element(page.getByText("The electron is a crowd", { exact: true })).toBeVisible();
    expect(segments()[0]).toBe("almost");

    // The note goes with its verdict.
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
    expect(barNote()).toBe("");
  });

  it("says in a notebook replay that “I said it right” didn't go through", async () => {
    allowMicrophone();
    const grade = wrongGrade(crypto.randomUUID());

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockResolvedValue({ feedback: missedReplay(grade), grade, status: "graded" });

    openPractice(spokenAnswerStep(), {
      finish: vi.fn<Actions["finish"]>().mockResolvedValue(null),
      record,
      spokenTakes: spokenTakes(async () => ({ status: "failed" })),
    });

    await sayIt();
    await pressISaidItRight();

    await expect.poll(barNote).toBe(FAILED_NOTE);
    await expect.element(iSaidItRight()).toBeVisible();
  });

  it("says in 'Say it again' that the take already counted", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();

    renderSayItAgain({
      answer: async () => stillTake(takeId),
      finish: async () => null,
      spokenTakes: spokenTakes(async () => ({ status: "counted" })),
    });

    await sayIt();
    await pressISaidItRight();

    await expect.poll(barNote).toBe(COUNTED_NOTE);
    await expect.element(iSaidItRight()).not.toBeInTheDocument();
    await expect.element(verdict("Not quite")).toBeVisible();
  });

  it("shows a take disputed in an earlier sitting as not counted, with nothing to send", async () => {
    const step = spokenAnswerStep();
    const lesson = buildLesson([step, teachingStep("check")]);

    const resume = [
      {
        ...runAnswer({ answerText: "The electron is a crowd", isCorrect: false, stepId: step.id }),
        result: {
          ...runAnswer({ answerText: "The electron is a crowd", stepId: step.id }).result,
          checked: false,
          correctAnswer: TARGET,
          disputed: true,
          isCorrect: false,
        },
      },
    ];

    const adapters = buildAdapters(lesson, {
      spokenTakes: spokenTakes(async () => ({ status: "failed" })),
      startLesson: () => Promise.resolve(startedRun({ answers: resume })),
    });

    renderLessonPlayer({ adapters, lesson, resume });
    const back = page.getByRole("button", { name: "Previous screen" });

    await expect.element(back).toBeEnabled();

    await back.click();

    await expect.element(verdict("Not counted")).toBeVisible();
    await expect.element(page.getByText("What we heard")).not.toBeInTheDocument();
    await expect.element(page.getByText("Not checked this time")).not.toBeInTheDocument();
    await expect.element(iSaidItRight()).not.toBeInTheDocument();
    expect(page.getByRole("button", { name: "Send recording" }).query()).toBeNull();
    expect(segments()[0]).toBe("done");
  });

  it("isn't offered on a take the server doesn't hold open", async () => {
    allowMicrophone();

    openSpokenLesson({
      gradeSpokenAnswer: async () => ({ grade: wrongGrade(null), status: "graded" }),
      spokenTakes: spokenTakes(async () => ({ status: "failed" })),
    });

    await sayIt();

    await expect.element(verdict("Almost there")).toBeVisible();
    await expect.element(iSaidItRight()).not.toBeInTheDocument();
  });

  it("saves the lesson's end only once a dispute on its way is answered, and Continue never waits for it", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();

    const adapters = openSpokenLesson({
      gradeSpokenAnswer: async () => ({ grade: wrongGrade(takeId), status: "graded" }),
      spokenTakes: spokenTakes(() => answer.promise),
    });

    await sayIt();
    await pressISaidItRight();
    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByText("Saving your progress…").first()).toBeVisible();
    expect(adapters.completeLesson).not.toHaveBeenCalled();

    answer.resolve({ recording: "wanted", status: "disputed" });

    await expect.poll(() => vi.mocked(adapters.completeLesson).mock.calls.length).toBe(1);
  });

  it("stops counting a notebook replay, which finishes once the dispute is answered", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const grade = wrongGrade(takeId);

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockResolvedValue({ feedback: missedReplay(grade), grade, status: "graded" });

    const finish = vi.fn<Actions["finish"]>().mockResolvedValue(null);
    const takes = spokenTakes(() => answer.promise);
    openPractice(spokenAnswerStep(), { finish, record, spokenTakes: takes });

    await sayIt();

    await expect.element(verdict("Almost there")).toBeVisible();
    expect(segments()).toStrictEqual(["wrong"]);

    await pressISaidItRight();
    await page.getByRole("button", { name: /^Continue/u }).click();

    expect(finish).not.toHaveBeenCalled();

    answer.resolve({ recording: "notWanted", status: "disputed" });

    await expect
      .poll(() => finish.mock.calls)
      .toStrictEqual([[{ answerIds: [takeId], roundId: ROUND_ID }]]);
  });

  it("stops counting a take in 'Say it again', leaving its Try again, and ends a round with nothing counted where it was opened", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();

    const takes = spokenTakes(async () => ({ recording: "wanted", status: "disputed" }));
    const finish = vi.fn<PronunciationRoundActions["finish"]>().mockResolvedValue(null);

    const actions: PronunciationRoundActions = {
      answer: async () => stillTake(takeId),
      finish,
      spokenTakes: takes,
    };

    renderSayItAgain(actions);

    await sayIt();

    await expect.element(verdict("Not quite")).toBeVisible();
    await expect.element(page.getByText("steel", { exact: true })).toBeVisible();

    await pressISaidItRight();

    await expect.element(verdict("Not counted")).toBeVisible();
    await expect.element(page.getByText(/steel/u)).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Send recording" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(segments()).toStrictEqual(["done"]);

    await expect.element(page.getByRole("button", { name: "See result" })).not.toBeInTheDocument();

    const done = page.getByRole("link", { name: /^Done/u });

    await expect.element(done).toHaveAttribute("href", "/today");
    expect(finish).not.toHaveBeenCalled();
  });

  it("holds the last sentence's See result while its dispute is on its way, then leaves with Done when nothing counted", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const finish = vi.fn<PronunciationRoundActions["finish"]>().mockResolvedValue(null);

    renderSayItAgain({
      answer: async () => stillTake(takeId),
      finish,
      spokenTakes: spokenTakes(() => answer.promise),
    });

    await sayIt();
    await pressISaidItRight();

    const result = page.getByRole("button", { name: "See result" });

    await expect.element(result).toHaveAttribute("aria-busy", "true");
    await expect.element(result).toBeDisabled();

    answer.resolve({ recording: "wanted", status: "disputed" });

    await expect
      .element(page.getByRole("link", { name: /^Done/u }))
      .toHaveAttribute("href", "/today");

    expect(finish).not.toHaveBeenCalled();
  });

  it("leaves a newer take's mark in 'Say it again' when an earlier take's dispute is answered late", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const takes = spokenTakes(() => answer.promise);
    const finish = vi.fn<PronunciationRoundActions["finish"]>().mockResolvedValue(null);

    const answerTake = vi
      .fn<PronunciationRoundActions["answer"]>()
      .mockResolvedValueOnce(stillTake(takeId))
      .mockResolvedValueOnce(stillTake(null));

    renderSayItAgain({ answer: answerTake, finish, spokenTakes: takes });

    await sayIt();
    await pressISaidItRight();

    await expect.element(iSaidItRight()).toHaveAttribute("aria-busy", "true");

    await page.getByRole("button", { name: "Try again" }).click();
    await sayIt();

    // A take counts the earlier takes of its sentence, so the retake waits for the dispute.
    expect(answerTake).toHaveBeenCalledOnce();

    answer.resolve({ recording: "wanted", status: "disputed" });

    await expect.poll(segments).toStrictEqual(["right"]);
    expect(answerTake).toHaveBeenCalledTimes(2);

    await page.getByRole("button", { name: "See result" }).click();

    await expect.element(page.getByText("Not saved yet", { exact: false })).toBeVisible();
    expect(finish).toHaveBeenCalledOnce();
    expect(segments()).toStrictEqual(["right"]);
  });

  it("grades a round's next sentence only once an earlier sentence's dispute is answered, then ends", async () => {
    allowMicrophone();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const finish = vi.fn<PronunciationRoundActions["finish"]>().mockResolvedValue(null);

    const answerTake = vi
      .fn<PronunciationRoundActions["answer"]>()
      .mockResolvedValueOnce(stillTake(crypto.randomUUID()))
      .mockResolvedValueOnce(stillTake(null));

    renderSayItAgain(
      { answer: answerTake, finish, spokenTakes: spokenTakes(() => answer.promise) },
      2,
    );

    await sayIt();
    await pressISaidItRight();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await sayIt();

    expect(answerTake).toHaveBeenCalledOnce();

    answer.resolve({ recording: "notWanted", status: "disputed" });

    await expect.poll(segments).toStrictEqual(["done", "right"]);

    await page.getByRole("button", { name: "See result" }).click();

    await expect.poll(() => finish.mock.calls.length).toBe(1);
  });

  it("sends a lesson's next answer only once a dispute on its way is answered", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();

    const gradeSpokenAnswer = vi
      .fn<GradeSpokenAnswer>()
      .mockResolvedValue({ grade: wrongGrade(takeId), status: "graded" });

    const lesson = buildLesson([
      spokenAnswerStep({ id: "first" }),
      spokenAnswerStep({ id: "second" }),
      teachingStep("summary"),
    ]);

    const adapters = buildAdapters(lesson, {
      gradeSpokenAnswer,
      spokenTakes: spokenTakes(() => answer.promise),
    });

    renderLessonPlayer({ adapters, lesson });

    await sayIt();
    await pressISaidItRight();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await sayIt();

    // The next answer counts the takes held before it, so the dispute reaches the server first.
    expect(gradeSpokenAnswer).toHaveBeenCalledOnce();

    answer.resolve({ recording: "notWanted", status: "disputed" });

    await expect.poll(() => gradeSpokenAnswer.mock.calls.length).toBe(2);
  });

  it("sends a notebook replay's next answer only once a dispute on its way is answered", async () => {
    allowMicrophone();
    const takeId = crypto.randomUUID();
    const answer = Promise.withResolvers<SpokenDisputeOutcome>();
    const grade = wrongGrade(takeId);
    const [entry] = practiceEntries(spokenAnswerStep());
    assert(entry);

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockResolvedValue({ feedback: missedReplay(grade), grade, status: "graded" });

    openPractice(
      null,
      { record, spokenTakes: spokenTakes(() => answer.promise) },
      undefined,
      undefined,
      { practice: [entry, { ...entry, mistakeId: "second-mistake", showing: "mistake:second:1" }] },
    );

    await sayIt();
    await pressISaidItRight();
    await page.getByRole("button", { name: /^Continue/u }).click();
    await sayIt();

    expect(record).toHaveBeenCalledOnce();

    answer.resolve({ recording: "notWanted", status: "disputed" });

    await expect.poll(() => record.mock.calls.length).toBe(2);
  });
});
