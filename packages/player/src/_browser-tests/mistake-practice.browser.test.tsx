import {
  activityContentFixtures,
  engineModeFixtures,
} from "@zoonk/testing/fixtures/activity-contents";
import { afterEach, describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { allowMicrophone } from "../_test-utils/microphone";
import {
  type Actions,
  ROUND_ID,
  SUMMARY,
  bankQuestion,
  practiceFeedback as feedback,
  openPractice,
  practiceEntries,
} from "../_test-utils/mistake-practice";
import { chooseScreenOption } from "../_test-utils/screen-options";
import {
  activityStep,
  languageStep,
  spokenAnswerStep,
  spokenSentenceStep,
  teachingStep,
} from "../preview/preview-steps";

function matchCard(name: string) {
  return page.getByRole("button", { exact: true, name });
}

function verdict() {
  return page.getByRole("region", { name: "Answer feedback" });
}

function missedPractice(explanation: string): ReturnType<typeof feedback> {
  const graded = feedback();

  return {
    ...graded,
    fixed: false,
    fixedMistakeIds: [],
    isCorrect: false,
    lessonResult: graded.lessonResult && {
      ...graded.lessonResult,
      feedback: explanation,
      isCorrect: false,
    },
    mistakeStatus: "open",
  };
}

describe("exact lesson mistake practice", () => {
  afterEach(() => vi.restoreAllMocks());

  it("continues a checked typed replay with a fresh Enter, keeping feedback while Enter is held", async () => {
    const actions = openPractice(teachingStep("typedAnswer"));
    await page.getByRole("textbox").fill("Where the electron is likely to be");
    await userEvent.keyboard("{Enter>8}{/Enter}");

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    await userEvent.keyboard("{Enter}");

    await expect.element(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    expect(actions.finish).toHaveBeenCalledWith({ answerIds: ["saved-answer"], roundId: ROUND_ID });
  });

  it("checks the original lesson option and counts the saved answer before leaving the round open", async () => {
    const step = teachingStep("check");
    const actions = openPractice(step);

    await page
      .getByRole("radio", { name: "Where the electron is most likely to be found" })
      .click();

    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    expect(actions.answer).toHaveBeenCalledWith(
      expect.objectContaining({
        answer: { kind: "check", optionId: "likely" },
        mistakeId: "original-mistake",
        stepId: step.id,
      }),
    );

    expect(actions.answer).not.toHaveBeenCalledWith(
      expect.objectContaining({ itemId: expect.any(String) }),
    );

    const leave = page.getByRole("link", { exact: true, name: "Leave" });

    await expect.element(leave).toHaveAttribute("href", "/mistakes");
    await expect.element(leave).toHaveAccessibleDescription("What you answered counts.");

    expect(actions.finish).not.toHaveBeenCalled();
  });

  it("keeps a typed draft and resends the same attempt after a lost response", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockRejectedValueOnce(new Error("Network lost"))
      .mockResolvedValue(feedback());

    openPractice(teachingStep("typedAnswer"), { answer });
    const field = page.getByRole("textbox");
    await field.fill("Where the electron is likely to be");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("alert")).toHaveTextContent("Not saved yet Try again");

    await expect.element(field).toHaveValue("Where the electron is likely to be");

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(answer.mock.calls[0]?.[0]).toStrictEqual(answer.mock.calls[1]?.[0]);
  });

  it("sends the held answer once on reconnect and never submits an untried draft", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(feedback());

    openPractice(teachingStep("typedAnswer"), { answer });
    await page.getByRole("textbox").fill("Where the electron is likely to be");
    globalThis.dispatchEvent(new Event("online"));

    expect(answer).not.toHaveBeenCalled();

    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

    try {
      await page.getByRole("button", { name: /^Check/u }).click();

      await expect.element(page.getByRole("alert")).toHaveTextContent("Connection lost Try again");

      online.mockReturnValue(true);
      globalThis.dispatchEvent(new Event("online"));
      globalThis.dispatchEvent(new Event("online"));

      await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
      expect(answer).toHaveBeenCalledTimes(2);
      expect(answer.mock.calls[1]).toStrictEqual(answer.mock.calls[0]);
    } finally {
      online.mockRestore();
    }
  });

  it("uses a new attempt when the learner edits a failed typed answer", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue(feedback());

    openPractice(teachingStep("typedAnswer"), { answer });
    await page.getByRole("textbox").fill("First answer");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("alert")).toBeVisible();

    await page.getByRole("textbox").fill("A revised answer");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(answer.mock.calls[0]?.[0].attemptId).not.toBe(answer.mock.calls[1]?.[0].attemptId);
  });

  it("shows an unchecked answer without counting it as a saved answer", async () => {
    const actions = openPractice(teachingStep("typedAnswer"), {
      answer: vi.fn<Actions["answer"]>().mockResolvedValue(feedback(false)),
    });

    await page.getByRole("textbox").fill("A paraphrase");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

    await page.getByRole("button", { name: /^Continue/u }).click();

    await expect.element(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    expect(actions.finish).toHaveBeenCalledExactlyOnceWith({ answerIds: [], roundId: ROUND_ID });
  });

  it("keeps a replay's cards still while waiting for the grade and when it arrives", async () => {
    const pending = Promise.withResolvers<Awaited<ReturnType<Actions["answer"]>>>();
    const answer = vi.fn<Actions["answer"]>().mockReturnValue(pending.promise);
    const content = engineModeFixtures.board.place;
    openPractice(activityStep({ content }), { answer });

    await page.getByRole("button", { name: /^Posters/u }).click();
    await page.getByRole("button", { name: /^Done/u }).click();
    await page.getByRole("button", { name: /^Badges/u }).click();
    await page.getByRole("button", { name: /^To do/u }).click();
    await page.getByRole("button", { name: /^Invitations/u }).click();
    await page.getByRole("button", { name: /^Doing/u }).click();
    const card = page.getByText(/^Badges/u);
    const top = card.element().getBoundingClientRect().top;
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.poll(() => answer.mock.calls.length).toBe(1);

    const waiting = card.element().getBoundingClientRect().top;
    pending.resolve(missedPractice(content.check.explanation));

    await expect.element(verdict()).toBeVisible();
    expect([waiting, card.element().getBoundingClientRect().top]).toStrictEqual([top, top]);
  });

  it("keeps the marked words in place and explains each mark after a replay", async () => {
    const content = activityContentFixtures.markText;

    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue(missedPractice(content.check.explanation));

    openPractice(activityStep({ content }), { answer });
    const word = page.getByRole("checkbox", { name: "whisper" });
    await word.click();
    await page.getByRole("checkbox", { name: "There" }).click();
    const top = word.element().getBoundingClientRect().top;
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict()).toBeVisible();
    expect(word.element().getBoundingClientRect().top).toBe(top);
    await expect.element(page.getByText("Wrong mark")).not.toBeInTheDocument();

    await verdict().getByRole("button", { name: "Explain" }).click();
    const sheet = page.getByRole("dialog", { name: "Explain" });

    await expect.element(sheet.getByText(/The birds are quiet nearby/u)).toBeVisible();
    await expect.element(sheet.getByText(/Far away their voices carry/u)).toBeVisible();
    await expect.element(sheet.getByText("Wrong mark")).toBeVisible();
  });

  it("waits on Continue while a lesson's board is played, then names its first wrong try", async () => {
    const graded = feedback();

    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...graded,
        isCorrect: false,
        lessonResult: graded.lessonResult && { ...graded.lessonResult, isCorrect: false },
      });

    openPractice(languageStep("matchColumns"), { answer });

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeDisabled();

    await matchCard("Electron").click();
    await matchCard("Positive charge").click();
    await matchCard("Negative charge").click();
    await matchCard("Proton").click();
    await matchCard("Positive charge").click();
    await matchCard("Neutron").click();
    await matchCard("No charge").click();

    await expect.element(verdict()).toBeVisible();

    await verdict().getByRole("button", { name: "Explain" }).click();

    await expect
      .element(
        page
          .getByRole("dialog", { name: "Explain" })
          .getByText("Electron → Positive charge", { exact: true }),
      )
      .toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: expect.objectContaining({ mistakes: 1 }) }),
    );
  });

  it("shows a long sample where the empty field was, without opening Explain", async () => {
    const sample =
      "An electron cloud shows where an electron is likely to be found. The denser the cloud, the more likely it is to be found there.";

    const skipped = feedback(false);

    openPractice(teachingStep("typedAnswer"), {
      answer: async () => ({
        ...skipped,
        answerId: "revealed",
        lessonResult: skipped.lessonResult && { ...skipped.lessonResult, correctAnswer: sample },
      }),
    });

    await page.getByRole("button", { name: "I don’t know yet" }).click();

    await expect.element(page.getByText(sample)).toBeVisible();

    await expect
      .element(verdict().getByRole("button", { name: "Explain" }))
      .not.toBeInTheDocument();

    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
  });

  it("reveals the original fill-in without guessing", async () => {
    const step = languageStep("fillBlank");

    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({ ...feedback(false), answerId: "reveal" });

    openPractice(step, { answer });
    await page.getByRole("button", { exact: true, name: "I don’t know yet" }).click();

    await expect.element(verdict().getByText("Here’s a good answer")).toBeVisible();

    expect(answer).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { dontKnow: true }, stepId: step.id }),
    );
  });

  it("shows the remaining partners when a learner gives up partway through a board", async () => {
    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({ ...feedback(false), answerId: "reveal" });

    openPractice(languageStep("matchColumns"), { answer });
    await matchCard("Electron").click();
    await matchCard("Negative charge").click();
    await page.getByRole("button", { exact: true, name: "I don’t know yet" }).click();

    await expect.element(verdict().getByText("Here’s a good answer")).toBeVisible();
    await expect.element(matchCard("Proton, matched with Positive charge")).toBeVisible();

    expect(answer).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ answer: { dontKnow: true } }),
    );
  });

  it("reveals the answer without a wrong verdict and keeps the no-guessing reminder in place", async () => {
    const skipped = feedback(false);

    const answer = vi
      .fn<Actions["answer"]>()
      .mockResolvedValue({
        ...skipped,
        answerId: "reveal",
        lessonResult: skipped.lessonResult && {
          ...skipped.lessonResult,
          correctAnswer: "Where the electron is most likely to be found",
          feedback: "The cloud shows probability.",
        },
      });

    openPractice(teachingStep("check"), { answer }, undefined, {
      kind: "noGuessing",
      lesson: null,
    });

    const note = page.getByText(/Only answer when/u);

    await expect.element(note).toBeVisible();

    await page.getByRole("button", { name: "I’m not sure" }).click();

    await expect.element(verdict().getByText("Here’s a good answer")).toBeVisible();
    await expect.element(verdict().getByText("The cloud shows probability.")).toBeVisible();
    await expect.element(note).toBeVisible();
    expect(answer).toHaveBeenCalledOnce();
  });

  it("offers the same choice controls as a block after resuming a round", async () => {
    const progress = [{ answerId: null, disputed: false, fixed: 0, verdict: "read" as const }];
    openPractice(null, {}, bankQuestion("multipleChoice"), undefined, { progress });

    await expect.element(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "I don’t know yet" }))
      .not.toBeInTheDocument();

    await page.getByRole("radio").first().click();
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(verdict()).toBeVisible();
  });

  it("keeps a throttled recording for retry, but starts a fresh attempt when no speech was heard", async () => {
    allowMicrophone();

    const grade = {
      attemptId: crypto.randomUUID(),
      disputeId: null,
      explanation: null,
      isCorrect: true,
      score: 1,
      transcript: "How much is the rent?",
      words: [],
      wordsToPractice: [],
    };

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockResolvedValueOnce({ retryAfterSeconds: 1, status: "slowDown" })
      .mockResolvedValueOnce({ status: "noSpeech" })
      .mockResolvedValue({ feedback: feedback(), grade, status: "graded" });

    openPractice(spokenAnswerStep(), { record });
    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.element(page.getByRole("alert")).toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();
    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(record.mock.calls[0]?.[0]).toStrictEqual(record.mock.calls[1]?.[0]);
    expect(record.mock.calls[1]?.[0].attemptId).not.toBe(record.mock.calls[2]?.[0].attemptId);
    expect(record.mock.calls[0]?.[0].practiceDurationMs).toBeGreaterThanOrEqual(0);
  });

  it("asks again after a missed start, sending every later take without its startup time", async () => {
    allowMicrophone();

    const grade = {
      attemptId: crypto.randomUUID(),
      disputeId: null,
      explanation: null,
      isCorrect: true,
      score: 1,
      transcript: "How much is the rent?",
      words: [],
      wordsToPractice: [],
    };

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockResolvedValueOnce({ status: "missedStart" })
      .mockResolvedValueOnce({ status: "noSpeech" })
      .mockResolvedValue({ feedback: feedback(), grade, status: "graded" });

    openPractice(spokenAnswerStep(), { record });
    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect
      .element(page.getByText("We may have missed the start. Say it again."))
      .toBeVisible();

    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.poll(() => record.mock.calls).toHaveLength(2);

    await page.getByRole("button", { exact: true, name: "Record" }).click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(record.mock.calls[0]?.[0].micStartupMs).toBeGreaterThanOrEqual(0);
    expect(record.mock.calls[1]?.[0]).not.toHaveProperty("micStartupMs");
    expect(record.mock.calls[2]?.[0]).not.toHaveProperty("micStartupMs");
  });

  it.each([
    { asked: "listening", expected: "Quanto é o aluguel?", stored: "How much is the rent?" },
    { asked: "speaking", expected: "How much is the rent?", stored: "Quanto é o aluguel?" },
  ])(
    "reveals the $asked version of a skipped sentence, discarding any unfinished tiles",
    async ({ asked, expected, stored }) => {
      const skipped = feedback(false);

      const answer = vi
        .fn<Actions["answer"]>()
        .mockResolvedValue({
          ...skipped,
          lessonResult: skipped.lessonResult && {
            ...skipped.lessonResult,
            checked: true,
            correctAnswer: stored,
            feedback: null,
          },
        });

      openPractice(spokenSentenceStep(), {
        answer,
        record: vi.fn<NonNullable<Actions["record"]>>(),
      });

      if (asked === "listening") {
        await chooseScreenOption("I can’t talk now");
        await page.getByRole("button", { name: /^quanto$/iu }).click();
      }

      await page.getByRole("button", { exact: true, name: "I don’t know yet" }).click();

      await expect.element(verdict().getByText("Here’s a good answer")).toBeVisible();
      expect(verdict().element().textContent).toContain(expected);
      expect(verdict().element().textContent).not.toContain(stored);

      const placed = page.getByRole("group", { name: "Your answer" });

      await expect.element(placed.getByRole("button")).not.toBeInTheDocument();
    },
  );

  it("offers no typing for a speaking mistake the learner can't say, keeping the way back to Record", async () => {
    openPractice(spokenAnswerStep(), { record: vi.fn<NonNullable<Actions["record"]>>() });
    await chooseScreenOption("I can’t talk now");

    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { exact: true, name: "Record" }))
      .not.toBeInTheDocument();

    await chooseScreenOption("I can talk now");

    await expect.element(page.getByRole("button", { exact: true, name: "Record" })).toBeVisible();
  });

  it("keeps a spoken recording for a network retry, still offering Record in the bar, and sends its original step", async () => {
    allowMicrophone();

    const grade = {
      attemptId: crypto.randomUUID(),
      disputeId: null,
      explanation: null,
      isCorrect: true,
      score: 1,
      transcript: "How much is the rent?",
      words: [],
      wordsToPractice: [],
    };

    const record = vi
      .fn<NonNullable<Actions["record"]>>()
      .mockRejectedValueOnce(new Error("Network lost"))
      .mockResolvedValue({ feedback: feedback(), grade, status: "graded" });

    const step = spokenAnswerStep();
    openPractice(step, { record });
    const recordButton = page.getByRole("button", { exact: true, name: "Record" });

    await expect.element(recordButton).toBeVisible();
    expect(recordButton.element().closest("[data-slot=question-actions]")).not.toBeNull();
    await expect.element(page.getByRole("button", { name: /^Check/u })).not.toBeInTheDocument();

    await recordButton.click();
    await page.getByRole("button", { name: /^Stop/u }).click();

    await expect.element(page.getByRole("alert")).toBeVisible();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();

    await expect.element(recordButton).toBeVisible();
    expect(recordButton.element().closest("[data-slot=bottom-bar]")).not.toBeNull();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();
    expect(record.mock.calls[0]?.[0]).toStrictEqual(record.mock.calls[1]?.[0]);
    expect(record.mock.calls[1]?.[0].stepId).toBe(step.id);
  });
});

async function answerAndContinue() {
  await page.getByRole("textbox").fill("A paraphrase");
  await page.getByRole("button", { name: /^Check/u }).click();

  await expect.element(page.getByRole("region", { name: "Answer feedback" })).toBeVisible();

  await page.getByRole("button", { name: /^Continue/u }).click();
}

describe("the end of a mistake practice run", () => {
  afterEach(() => vi.restoreAllMocks());

  const MORE = { ...SUMMARY, hasMorePractice: true };

  it("leads with Done and loads a fresh batch for Practice again, saying so when that fails", async () => {
    const again = vi
      .fn<Actions["again"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        practice: practiceEntries(teachingStep("typedAnswer")),
        progress: [],
        roundId: "next-round",
      });

    openPractice(teachingStep("typedAnswer"), {
      again,
      finish: vi.fn<Actions["finish"]>().mockResolvedValue(MORE),
    });

    await answerAndContinue();

    await expect
      .element(page.getByRole("link", { name: /^Done/u }))
      .toHaveAttribute("href", "/mistakes");

    await page.getByRole("button", { name: /^Practice again/u }).click();

    await expect.element(page.getByText("Not saved yet")).toBeVisible();

    await page.getByRole("button", { name: /^Practice again/u }).click();

    await expect.element(page.getByRole("textbox")).toBeVisible();
    expect(again).toHaveBeenCalledTimes(2);
  });

  it("offers no Practice again when only today's misses are left, as the finish says", async () => {
    openPractice(teachingStep("typedAnswer"), {
      answer: vi.fn<Actions["answer"]>().mockResolvedValue(feedback(false)),
      finish: vi.fn<Actions["finish"]>().mockResolvedValue(SUMMARY),
    });

    await answerAndContinue();

    await expect.element(page.getByRole("link", { name: /^Done/u })).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: /^Practice again/u }))
      .not.toBeInTheDocument();
  });

  it("keeps the whole round for retry after the last answer saved but the finish failed", async () => {
    const finish = vi
      .fn<Actions["finish"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue({
        ...SUMMARY,
        story: {
          ...SUMMARY.story,
          beats: SUMMARY.story.beats.map((beat) => ({ ...beat, total: 2 })),
        },
        total: 2,
      });

    const progress = [
      { answerId: "earlier", disputed: false, fixed: 1, verdict: "right" as const },
    ];

    openPractice(teachingStep("typedAnswer"), { finish }, undefined, undefined, { progress });

    await expect.element(page.getByRole("progressbar", { name: "Question 2 of 2" })).toBeVisible();

    await answerAndContinue();
    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByText("1 mistake fixed")).toBeVisible();
    await expect.element(page.getByText("1 of 2 right")).not.toBeInTheDocument();

    expect(finish).toHaveBeenLastCalledWith({
      answerIds: ["earlier", "saved-answer"],
      roundId: ROUND_ID,
    });
  });

  it("refreshes a stale question without sending its answer again, even if the first read fails", async () => {
    const answer = vi.fn<Actions["answer"]>().mockResolvedValue("stale");

    const again = vi
      .fn<Actions["again"]>()
      .mockResolvedValueOnce(null)
      .mockResolvedValue({
        practice: [],
        progress: [{ answerId: "elsewhere", disputed: false, fixed: 1, verdict: "right" }],
        roundId: ROUND_ID,
      });

    const { finish } = openPractice(teachingStep("typedAnswer"), { again, answer });
    await page.getByRole("textbox").fill("A paraphrase");
    await page.getByRole("button", { name: /^Check/u }).click();

    await expect.element(page.getByRole("textbox")).toHaveValue("A paraphrase");

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("heading", { name: "Practice complete" })).toBeVisible();
    expect(answer).toHaveBeenCalledOnce();
    expect(finish).toHaveBeenCalledExactlyOnceWith({ answerIds: ["elsewhere"], roundId: ROUND_ID });
  });

  it("goes on to the day's next stop from a day's block", async () => {
    openPractice(
      teachingStep("typedAnswer"),
      { finish: vi.fn<Actions["finish"]>().mockResolvedValue(MORE) },
      undefined,
      undefined,
      { dayBlock: true, doneHref: "/session" },
    );

    await answerAndContinue();

    await expect
      .element(page.getByRole("link", { name: /^Continue/u }))
      .toHaveAttribute("href", "/session");

    await expect
      .element(page.getByRole("button", { name: /^Practice again/u }))
      .not.toBeInTheDocument();
  });

  it("says an emptied day's block is already fixed, holding it until its completion goes through", async () => {
    const finish = vi
      .fn<Actions["finish"]>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(SUMMARY);

    openPractice(null, { finish }, undefined, undefined, { dayBlock: true, doneHref: "/session" });

    await expect.element(page.getByRole("heading", { name: "Already fixed" })).toBeVisible();

    await expect
      .element(page.getByText("We couldn’t mark it done. Check your connection."))
      .toBeVisible();

    await page.getByRole("button", { name: "Try again" }).click();

    await expect.element(page.getByRole("heading", { name: "Already fixed" })).toBeVisible();

    await expect
      .element(page.getByRole("link", { name: /^Done/u }))
      .toHaveAttribute("href", "/session");

    expect(finish).toHaveBeenCalledTimes(2);
    expect(finish).toHaveBeenLastCalledWith({ answerIds: [], roundId: ROUND_ID });
  });
});
