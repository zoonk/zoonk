import { type PlayableSpokenAnswerStep } from "@zoonk/core/lesson-player/playable-lesson";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import { buildAdapters, renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { reopenAnswered } from "../_test-utils/reopen-answered";
import { sayIt } from "../_test-utils/say-it";
import {
  chooseScreenOption,
  closeScreenOptions,
  openScreenOptions,
} from "../_test-utils/screen-options";
import {
  type LessonPlayerAdapters,
  type LessonStartOutcome,
  type SpokenAnswerOutcome,
} from "../lesson/lesson-player-types";
import { CHECK_BOUNDS } from "../lesson/use-spoken-grading";
import { buildLesson } from "../preview/preview-lesson";
import { spokenAnswerStep, spokenSentenceStep, teachingStep } from "../preview/preview-steps";

type GradeSpokenAnswer = NonNullable<LessonPlayerAdapters["gradeSpokenAnswer"]>;

function openSpokenLesson({
  gradeSpokenAnswer,
  step = spokenAnswerStep(),
}: {
  gradeSpokenAnswer: GradeSpokenAnswer;
  step?: PlayableSpokenAnswerStep;
}) {
  const lesson = buildLesson([step, teachingStep("summary")]);
  return renderLessonPlayer({ adapters: buildAdapters(lesson, { gradeSpokenAnswer }), lesson });
}

function cue() {
  return document.querySelector("[data-slot=record-cue]");
}

function speakingOff() {
  return page.getByRole("status").filter({ hasText: "Speaking is off for today." });
}

function hang<T>(): Promise<T> {
  return new Promise<T>(() => {});
}

describe("spoken answers", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("sends how long the microphone took to start, and leaves it out of every later take after a missed start", async () => {
    allowMicrophone();

    const gradeSpokenAnswer = vi
      .fn<GradeSpokenAnswer>(() => hang())
      .mockResolvedValueOnce({ status: "missedStart" })
      .mockResolvedValueOnce({ status: "noSpeech" });

    openSpokenLesson({ gradeSpokenAnswer });
    await sayIt();

    const note = page.getByText("We may have missed the start. Say it again.");

    await expect.element(note).toBeVisible();
    await expect.element(note).not.toHaveClass("text-destructive-text");
    await expect.element(page.getByRole("button", { name: "Record" })).toBeVisible();
    expect(cue()?.textContent).toBe("Say it when “Speak now” appears");
    expect(gradeSpokenAnswer.mock.calls[0]?.[0].micStartupMs).toBeGreaterThanOrEqual(0);

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls).toHaveLength(2);
    expect(gradeSpokenAnswer.mock.calls[1]?.[0]).not.toHaveProperty("micStartupMs");
    await expect.element(note).not.toBeInTheDocument();

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls).toHaveLength(3);
    expect(gradeSpokenAnswer.mock.calls[2]?.[0]).not.toHaveProperty("micStartupMs");
  });

  it("resends the same failed take until a new recording or a change of mode", async () => {
    allowMicrophone();
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>().mockResolvedValue({ status: "failed" });
    openSpokenLesson({ gradeSpokenAnswer, step: spokenSentenceStep() });
    await sayIt();
    const retry = page.getByRole("button", { exact: true, name: "Try sending again" });

    await expect.element(page.getByText("Not checked this time")).toBeVisible();

    await retry.click();

    await expect.poll(() => gradeSpokenAnswer.mock.calls.length).toBe(2);

    expect(gradeSpokenAnswer.mock.calls[1]?.[0]).toStrictEqual(
      gradeSpokenAnswer.mock.calls[0]?.[0],
    );

    expect(gradeSpokenAnswer.mock.calls[1]?.[0].audio).toBe(
      gradeSpokenAnswer.mock.calls[0]?.[0].audio,
    );

    await sayIt();

    await expect.element(retry).toBeVisible();

    expect(gradeSpokenAnswer.mock.calls[2]?.[0].attemptId).not.toBe(
      gradeSpokenAnswer.mock.calls[0]?.[0].attemptId,
    );

    await chooseScreenOption("I can’t talk now");

    await expect.element(retry).not.toBeInTheDocument();

    await expect.element(page.getByText("Not checked this time")).not.toBeInTheDocument();
  });

  it("has a line nobody may hear compared by ear, and goes on with no verdict", async () => {
    allowMicrophone();
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>().mockResolvedValue({ status: "unheard" });
    const lesson = buildLesson([spokenAnswerStep(), teachingStep("summary")]);

    const checkStep = vi
      .fn<LessonPlayerAdapters["checkStep"]>()
      .mockResolvedValue({ status: "failed" });

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { checkStep, gradeSpokenAnswer }),
      lesson,
    });

    await sayIt();

    await expect.element(page.getByRole("button", { name: /recording|audio/u })).toBeVisible();

    await expect
      .element(page.getByRole("region", { name: "Answer feedback" }))
      .not.toBeInTheDocument();

    await expect.poll(() => checkStep.mock.calls[0]?.[0].answer).toStrictEqual({ kind: "said" });

    // As often as they like, and only on the device.
    await page.getByRole("button", { name: "Say it again" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.element(page.getByRole("button", { name: "Say it again" })).toBeVisible();
    expect(gradeSpokenAnswer).toHaveBeenCalledOnce();

    await page.getByRole("button", { name: "Continue" }).click();

    await expect
      .element(page.getByRole("button", { name: "Say it again" }))
      .not.toBeInTheDocument();
  });

  it("keeps the way back in place, turned off, while a recording is checked", async () => {
    allowMicrophone();
    const pending = Promise.withResolvers<SpokenAnswerOutcome>();
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>(() => pending.promise);
    const lesson = buildLesson([teachingStep("explanation"), spokenAnswerStep()]);
    renderLessonPlayer({ adapters: buildAdapters(lesson, { gradeSpokenAnswer }), lesson });

    await page.getByRole("button", { name: /^Continue/u }).click();
    const previous = page.getByRole("button", { name: "Previous screen" });

    await expect.element(previous).toHaveAttribute("aria-disabled", "false");

    await sayIt();

    await expect.poll(() => gradeSpokenAnswer.mock.calls.length).toBe(1);
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");

    pending.resolve({ status: "failed" });

    await expect.element(previous).toHaveAttribute("aria-disabled", "false");
  });

  it("never sends a spoken grade when the pending start is refused", async () => {
    allowMicrophone();
    const lesson = buildLesson([spokenSentenceStep(), teachingStep("summary")]);
    const admission = Promise.withResolvers<LessonStartOutcome>();
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>();

    renderLessonPlayer({
      adapters: buildAdapters(lesson, { gradeSpokenAnswer, startLesson: () => admission.promise }),
      lesson,
    });

    await sayIt();

    admission.resolve({
      availableAt: new Date(Date.now() + MS_PER_DAY).toISOString(),
      period: "rolling30Days",
      reason: "limitReached",
      tier: "free",
      total: 20,
    });

    await expect
      .element(page.getByRole("heading", { name: "You’ve used your free lessons" }))
      .toBeVisible();

    await expect.element(page.getByText("more tomorrow", { exact: true })).toBeVisible();

    await expect.element(page.getByRole("link", { name: "Subscribe" })).toBeVisible();
    expect(gradeSpokenAnswer).not.toHaveBeenCalled();
  });

  it("plays a spoken screen as listening when the learner can't talk now, for the day", async () => {
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>();
    const step = spokenSentenceStep();
    const first = openSpokenLesson({ gradeSpokenAnswer, step });

    await expect.element(page.getByText("How much is the rent?")).toBeVisible();

    await chooseScreenOption("I can’t talk now");

    const bank = page.getByRole("group", { name: "Word bank" });

    for (const word of [/^quanto$/iu, /^é$/iu, /^o$/iu, /^aluguel$/iu]) {
      // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
      await bank.getByRole("button", { name: word }).click();
    }

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();
    expect(gradeSpokenAnswer).not.toHaveBeenCalled();

    first.unmount();
    const second = openSpokenLesson({ gradeSpokenAnswer, step });

    await expect.element(page.getByRole("group", { name: "Word bank" })).toBeVisible();

    second.unmount();
    const third = openSpokenLesson({ gradeSpokenAnswer });

    await expect.element(speakingOff()).toBeVisible();
    await expect.element(page.getByText("The electron is a cloud")).not.toBeInTheDocument();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Turn back on" }).click();

    await expect.element(page.getByRole("button", { name: "Record" })).toBeVisible();

    third.unmount();
    openSpokenLesson({ gradeSpokenAnswer, step });

    await expect.element(page.getByRole("button", { name: "Record" })).toBeVisible();
  });

  it("shows a typed answer to a spoken screen again on a device set to speak", async () => {
    const typed = "The electron is a cloud";

    await reopenAnswered({
      adapters: { gradeSpokenAnswer: vi.fn<GradeSpokenAnswer>() },
      answer: { kind: "spokenAnswer", text: typed },
      answerText: typed,
      step: spokenAnswerStep(),
    });

    await expect.element(page.getByRole("textbox")).toHaveValue(typed);
    await expect.element(page.getByRole("button", { name: "Record" })).not.toBeInTheDocument();
  });

  it("saves the listening answer that replaced a slow spoken one only after that grade settles", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    allowMicrophone();

    const step = spokenSentenceStep();
    const lesson = buildLesson([step, teachingStep("summary")]);
    const late = Promise.withResolvers<SpokenAnswerOutcome>();
    const gradeSpokenAnswer = vi.fn<GradeSpokenAnswer>(() => late.promise);
    const adapters = buildAdapters(lesson, { gradeSpokenAnswer });
    renderLessonPlayer({ adapters, lesson });

    await sayIt();
    await vi.advanceTimersByTimeAsync(CHECK_BOUNDS.timeoutMs.spoken + 1000);
    await chooseScreenOption("I can’t talk now");

    const bank = page.getByRole("group", { name: "Word bank" });

    for (const word of [/^quanto$/iu, /^é$/iu, /^o$/iu, /^aluguel$/iu]) {
      // oxlint-disable-next-line no-await-in-loop -- The words go in one at a time, in order.
      await bank.getByRole("button", { name: word }).click();
    }

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("status").filter({ hasText: "Correct!" })).toBeVisible();

    await vi.advanceTimersByTimeAsync(1000);

    expect(adapters.checkStep).not.toHaveBeenCalled();

    late.resolve({ status: "failed" });

    await expect.poll(() => vi.mocked(adapters.checkStep).mock.calls.length).toBe(1);

    vi.useRealTimers();
  });

  it("keeps Record when the microphone is blocked, says how to allow it, and records once it's allowed", async () => {
    vi.spyOn(navigator.mediaDevices, "getUserMedia").mockRejectedValueOnce(
      new DOMException("Permission denied", "NotAllowedError"),
    );

    openSpokenLesson({ gradeSpokenAnswer: vi.fn<GradeSpokenAnswer>(), step: spokenSentenceStep() });
    await page.getByRole("button", { name: "Record" }).click();

    const blocked = page.getByText(
      "Allow the microphone in your browser settings, then press Record.",
    );

    await expect.element(blocked).toBeVisible();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();

    await openScreenOptions();

    await expect.element(page.getByRole("menuitem", { name: "I can’t talk now" })).toBeVisible();

    await closeScreenOptions();

    allowMicrophone();
    await page.getByRole("button", { name: "Record" }).click();

    await expect.element(page.getByRole("button", { name: /^Stop/u })).toBeVisible();
    await expect.element(blocked).not.toBeInTheDocument();
  });

  it("leaves out a speaking screen quietly on a device that can't record", async () => {
    // oxlint-disable-next-line no-useless-undefined -- A browser without MediaRecorder has none.
    vi.stubGlobal("MediaRecorder", undefined);

    try {
      openSpokenLesson({ gradeSpokenAnswer: vi.fn<GradeSpokenAnswer>() });

      await expect.element(page.getByRole("heading", { name: "Summary" })).toBeVisible();
      await expect.element(page.getByText("The electron is a cloud")).not.toBeInTheDocument();
      await expect.element(speakingOff()).not.toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
