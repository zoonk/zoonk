import { activityAnswerSchema } from "@zoonk/core/library/activities/activity-answer-schema";
import { activityContentSchema } from "@zoonk/core/library/activities/activity-templates";
import { type SpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import { activityContentFixtures, playedAnswers } from "@zoonk/testing/fixtures/activity-contents";
import { samplePractice } from "@zoonk/testing/fixtures/activity-contents/activity-checks";
import { describe, expect, it } from "vitest";
import { recordLessonScenarios } from "./_test-utils/lesson-scenarios";
import {
  builtStep,
  checkStep,
  explanationStep,
  fillBlankStep,
  heardInsteadStep,
  hookGuessStep,
  numberAnswerStep,
  spokenAnswerStep,
  stepResult,
  summaryStep,
  typedAnswerStep,
  workedExampleStep,
} from "./_test-utils/lesson-steps";
import { showAttemptInView } from "./_utils/lesson-attempts";
import { revealGuess } from "./_utils/lesson-results";
import { countLessonAnswers } from "./_utils/lesson-score";
import { lessonPlayerReducer } from "./lesson-player-reducer";
import { getLessonScreen } from "./lesson-player-screen";
import {
  type LessonPlayerAction,
  type LessonPlayerState,
  createInitialState,
  getCurrentStep,
} from "./lesson-player-state";
import {
  type LessonPlayerAnswer,
  type LessonRunAnswers,
  type PlayableLibraryStep,
} from "./lesson-player-types";
import { toRunAnswers } from "./use-held-answers";

const scenarios = recordLessonScenarios();

const STARTED_AT = "2026-10-05T10:00:00.000Z";
const ANSWERED_AT = "2026-10-05T10:01:00.000Z";
const LATER = "2026-10-05T10:02:00.000Z";
const HYPERDRIVE = { knownStepIds: [], streak: 0 };

const CLOUD_PICTURE = {
  alt: "A cloud",
  height: null,
  id: "cloud",
  url: "https://example.com/cloud.png",
  width: null,
};

function runAnswer(stepId: string, isCorrect: boolean, answeredAt = ANSWERED_AT) {
  const answer = { kind: "check", optionId: isCorrect ? "right" : "wrong" } as const;
  return { answer, answeredAt, isCorrect, result: stepResult(isCorrect), stepId };
}

function blankAnswer(
  word: string,
  isCorrect: boolean,
  answeredAt = ANSWERED_AT,
): LessonRunAnswers[number] {
  return {
    answer: { kind: "fillBlank", userAnswers: [word] },
    answeredAt,
    isCorrect,
    result: stepResult(isCorrect),
    stepId: "blank",
  };
}

function runStarted({
  answers,
  held,
}: Pick<Extract<LessonPlayerAction, { type: "runStarted" }>, "answers" | "held">) {
  return {
    answers,
    held,
    hyperdrive: HYPERDRIVE,
    replay: false,
    runId: "run",
    saved: false,
    startedAt: STARTED_AT,
    type: "runStarted",
  } as const;
}

function playOn(state: LessonPlayerState, actions: LessonPlayerAction[]): LessonPlayerState {
  return actions.reduce((current, action) => scenarios.act(current, action), state);
}

function play(steps: PlayableLibraryStep[], actions: LessonPlayerAction[]): LessonPlayerState {
  return playOn(
    scenarios.open({ hasMap: false, id: "lesson", steps, targetLanguage: null }),
    actions,
  );
}

function answerCheck(
  stepId: string,
  isCorrect: boolean,
  attemptId = `${stepId}-attempt`,
): LessonPlayerAction[] {
  return [
    {
      answer: { kind: "check", optionId: isCorrect ? "right" : "wrong" },
      stepId,
      type: "selectAnswer",
    },
    {
      counts: true,
      result: { ...stepResult(isCorrect), attemptId },
      stepId,
      type: "checkResolved",
    },
  ];
}

function verdict(stepId: string, isCorrect: boolean): LessonPlayerAction {
  return { counts: true, result: stepResult(isCorrect), stepId, type: "checkResolved" };
}

function blank(id: string, words: { answer: string; sentence: string }) {
  const step = fillBlankStep(id);

  return {
    ...step,
    exercise: {
      ...step.exercise,
      content: {
        answers: [words.answer],
        distractors: [],
        feedback: words.sentence,
        question: "Fill in the blank",
        template: "[BLANK]",
      },
    },
  };
}

function quizWithReason(reason: string): PlayableLibraryStep {
  const step = checkStep("quiz");

  return {
    ...step,
    content: {
      basis: null,
      options: [
        { id: "right", isCorrect: true, reason: "Because it is.", text: "Right" },
        { id: "wrong", isCorrect: false, reason, text: "Wrong" },
      ],
      question: "Question quiz?",
    },
    kind: "check",
  };
}

function patternTable(ending: string): PlayableLibraryStep {
  const { patternTable: table } = activityContentFixtures;

  return {
    ...checkStep("table"),
    content: activityContentSchema.parse({
      ...table,
      fields: {
        ...table.fields,
        rows: table.fields.rows.map((row, index) =>
          index === 1 ? { ...row, answer: ending } : row,
        ),
      },
    }),
    kind: "activity",
    minTolerance: null,
    offersSolution: false,
    roundedAnswer: null,
  };
}

/** The server's answer to "I said it right" on the spoken screen `say`. */
function disputeAnswered(dispute: SpokenDispute): LessonPlayerAction {
  return { dispute, stepId: "say", takeId: dispute.takeId, type: "disputeChanged" };
}

describe(lessonPlayerReducer, () => {
  it("returns to a practice retry and keeps its submitted debrief at the end", () => {
    const step = {
      ...checkStep("rate"),
      content: activityContentSchema.parse({
        ...activityContentFixtures.formulaModel,
        practice: samplePractice,
      }),
      kind: "activity" as const,
      minTolerance: null,
      offersSolution: true,
      roundedAnswer: null,
    };

    const steps = [step, checkStep("next")];

    const miss = {
      ...runAnswer(step.id, false),
      answer: {
        answer: { inputs: [{ name: "rate", value: 6 }], kind: "inputs" as const },
        kind: "activity" as const,
      },
    };

    const hit = {
      ...miss,
      answer: {
        ...miss.answer,
        answer: { ...miss.answer.answer, inputs: [{ name: "rate", value: 8 }] },
      },
      result: stepResult(true),
    };

    const corrected = play(steps, [
      runStarted({ answers: [miss], held: [] }),
      {
        answer: hit.answer,
        position: 0,
        result: hit.result,
        stepId: step.id,
        type: "practiceRetried",
      },
    ]);

    const reopened = play(steps, [runStarted({ answers: [hit], held: [] })]);

    for (const state of [corrected, reopened]) {
      expect(state.queue).toStrictEqual(["rate", "next"]);
      expect(state.firstVerdicts.rate).toBe(false);
      expect(state.results.rate?.isCorrect).toBe(true);
    }

    const answers = [miss, runAnswer("next", true)];

    const place = {
      atMap: false,
      examples: [],
      guesses: [],
      missing: [],
      round: 1,
      samples: [],
      stepId: step.id,
      view: "exercise" as const,
    };

    const retry = play(steps, [{ ...runStarted({ answers, held: [] }), place }]);

    expect(getLessonScreen(retry).practice).toStrictEqual({ round: 1, view: "exercise" });
    expect(retry.position).toBe(2);
    expect(retry.phase).toBe("playing");

    const reveal: LessonRunAnswers[number] = {
      ...miss,
      answer: { answer: { kind: "revealed" }, kind: "activity" },
      result: { ...stepResult(false), checked: false },
    };

    const debrief = play(steps, [
      { ...runStarted({ answers: [...answers, reveal], held: [] }), place },
    ]);

    expect(debrief.phase).toBe("feedback");
    expect(getLessonScreen(debrief).practice).toStrictEqual({ round: 1, view: "debrief" });

    expect(countLessonAnswers(debrief)).toStrictEqual({ correctCount: 1, incorrectCount: 1 });

    expect(debrief.position).toBe(2);

    const beforePlace = play(steps, [runStarted({ answers: [...answers, reveal], held: [] })]);

    expect(getLessonScreen(beforePlace).practice).toStrictEqual({ round: 1, view: "debrief" });

    expect(debrief.firstVerdicts).toStrictEqual({ next: true, rate: false });
    expect(scenarios.act(debrief, { type: "continue" }).phase).toBe("completed");

    const mixed = [miss, runAnswer("next", false), reveal];

    const moved = play(steps, [
      { ...runStarted({ answers: mixed, held: [] }), place },
      { type: "continue" },
    ]);

    const returned = play(steps, [
      { ...runStarted({ answers: mixed, held: [] }), place: moved.localPlace },
    ]);

    expect(getCurrentStep(returned)?.id).toBe("next");
    expect(returned.phase).toBe("playing");
  });

  it("resumes the exercise, then its unscored debrief until Continue without assigning a retry", () => {
    const step = {
      ...checkStep("budget"),
      content: activityContentSchema.parse(activityContentFixtures.play),
      kind: "activity" as const,
      minTolerance: null,
      offersSolution: false,
      roundedAnswer: null,
    };

    const steps = [step, checkStep("next")];
    const opened = play(steps, [{ type: "practiceStarted" }]);

    expect(opened.localPlace).toMatchObject({ round: 0, view: "exercise" });

    const resume = (answers: LessonRunAnswers, place = opened.localPlace) =>
      play(steps, [{ ...runStarted({ answers, held: [] }), place }]);

    expect(resume([]).resumedPlace?.view).toBe("exercise");

    const saved: LessonRunAnswers[number] = {
      ...runAnswer(step.id, false),
      answer: { answer: activityAnswerSchema.parse(playedAnswers.byEar), kind: "activity" },
      result: { ...stepResult(false), checked: false },
    };

    const shown = resume([saved]);

    expect(shown.phase).toBe("feedback");
    expect(getLessonScreen(shown).practice?.view).toBe("debrief");
    expect(shown.queue).toStrictEqual(["budget", "next"]);
    expect(shown.firstVerdicts).toStrictEqual({});

    const moved = scenarios.act(shown, { type: "continue" });

    expect(getCurrentStep(resume([saved], moved.localPlace))?.id).toBe("next");
  });

  it("un-counts a spoken take the learner disputed, keeping its recording only while its verdict shows", () => {
    const audio = new Blob(["take"]);
    const say: PlayableLibraryStep = { ...heardInsteadStep("say"), fromMemory: { tiles: [] } };
    const steps = [checkStep("quiz"), say, explanationStep("tip")];

    const spoken: LessonPlayerAction = {
      counts: true,
      result: { ...stepResult(false), dispute: { audio, status: "open", takeId: "take" } },
      stepId: "say",
      type: "checkResolved",
    };

    const missed = playOn(
      scenarios.open({ hasMap: false, id: "lesson", steps, targetLanguage: "de" }),
      [...answerCheck("quiz", false), { type: "continue" }, spoken],
    );

    expect(missed.queue).toStrictEqual(["quiz", "say", "tip", "quiz", "say"]);
    expect(missed.firstVerdicts).toStrictEqual({ quiz: false, say: false });

    const accepted: SpokenDispute = {
      audio,
      recording: "wanted",
      status: "disputed",
      takeId: "take",
    };

    const sending = playOn(missed, [
      disputeAnswered({ audio, status: "sending", takeId: "take" }),
      disputeAnswered({ ...accepted, takeId: "another take" }),
    ]);

    expect(sending.results.say?.dispute?.status).toBe("sending");
    expect(sending.firstVerdicts).toStrictEqual({ quiz: false, say: false });

    const disputed = scenarios.act(sending, disputeAnswered(accepted));

    expect(disputed.queue).toStrictEqual(["quiz", "say", "tip", "quiz"]);
    expect(disputed.firstVerdicts).toStrictEqual({ quiz: false });
    expect(disputed.misses.map((miss) => miss.stepId)).toStrictEqual(["quiz"]);
    expect(getLessonScreen(disputed).segments.slice(0, 2)).toStrictEqual(["wrong", "done"]);
    expect(disputed.results.say?.dispute?.audio).toBe(audio);

    const left = scenarios.act(disputed, { type: "continue" });

    expect(left.results.say?.dispute).toMatchObject({ audio: null, status: "disputed" });
  });

  it("un-counts a dispute answered after the learner moved on, without offering its recording again", () => {
    const audio = new Blob(["take"]);
    const steps = [spokenAnswerStep("say"), explanationStep("tip")];

    const left = play(steps, [
      {
        counts: true,
        result: { ...stepResult(false), dispute: { audio, status: "open", takeId: "take" } },
        stepId: "say",
        type: "checkResolved",
      },
      disputeAnswered({ audio, status: "sending", takeId: "take" }),
      { type: "continue" },
    ]);

    const disputed = scenarios.act(
      left,
      disputeAnswered({ audio, recording: "wanted", status: "disputed", takeId: "take" }),
    );

    expect(disputed.firstVerdicts).toStrictEqual({});
    expect(disputed.results.say?.dispute).toMatchObject({ audio: null, status: "disputed" });

    const failed = scenarios.act(
      left,
      disputeAnswered({ audio, status: "failed", takeId: "take" }),
    );

    expect(failed.results.say?.dispute).toStrictEqual({
      audio: null,
      left: true,
      status: "open",
      takeId: "take",
    });
  });

  it("keeps a recording the learner left behind gone when they come back before its dispute answers", () => {
    const audio = new Blob(["take"]);
    const steps = [spokenAnswerStep("say"), explanationStep("tip")];

    const back = play(steps, [
      {
        counts: true,
        result: { ...stepResult(false), dispute: { audio, status: "open", takeId: "take" } },
        stepId: "say",
        type: "checkResolved",
      },
      disputeAnswered({ audio, status: "sending", takeId: "take" }),
      { type: "continue" },
      { direction: "prev", type: "navigate" },
    ]);

    const disputed = scenarios.act(
      back,
      disputeAnswered({ audio, recording: "wanted", status: "disputed", takeId: "take" }),
    );

    expect(disputed.results.say).toMatchObject({
      dispute: { audio: null, status: "disputed" },
      disputed: true,
    });
  });

  it("restores a disputed spoken take as answered, counting neither way", () => {
    const steps = [checkStep("quiz"), spokenAnswerStep("say"), explanationStep("tip")];

    const disputed: LessonRunAnswers[number] = {
      answer: null,
      answeredAt: ANSWERED_AT,
      isCorrect: false,
      result: {
        ...stepResult(false),
        answerText: "The electron is a crowd",
        checked: false,
        correctAnswer: "The electron is a cloud",
        disputed: true,
      },
      stepId: "say",
    };

    const resumed = play(steps, [
      runStarted({ answers: [runAnswer("quiz", true), disputed], held: [] }),
    ]);

    expect(resumed.firstVerdicts).toStrictEqual({ quiz: true });
    expect(getCurrentStep(resumed)?.id).toBe("tip");
    expect(resumed.results.say).toMatchObject({ disputed: true, isCorrect: false });
    expect(getLessonScreen(resumed).segments.slice(0, 2)).toStrictEqual(["right", "done"]);
  });

  it("keeps a spoken verdict the server already counted, saying so until it's dismissed", () => {
    const steps = [spokenAnswerStep("say"), explanationStep("tip")];

    const counted = play(steps, [
      {
        counts: true,
        result: { ...stepResult(false), dispute: { audio: null, status: "open", takeId: "take" } },
        stepId: "say",
        type: "checkResolved",
      },
      disputeAnswered({ audio: null, status: "counted", takeId: "take" }),
    ]);

    expect(counted.results.say?.dispute?.status).toBe("counted");
    expect(counted.firstVerdicts).toStrictEqual({ say: false });

    const left = scenarios.act(counted, { type: "continue" });

    expect(left.results.say?.dispute).toBeNull();
  });

  it("shows the sample answer of an open answer the learner doesn't know, without a verdict", () => {
    const steps = [typedAnswerStep("first"), explanationStep("tip"), typedAnswerStep("last")];
    const shown = play(steps, [{ stepId: "first", type: "skipWriting" }]);

    expect(shown).toMatchObject({ notice: null, phase: "feedback", position: 0 });
    expect(shown.queue).toStrictEqual(["first", "tip", "last"]);
    expect(shown.skippedWritingStepIds).toStrictEqual(["first"]);
    expect(shown.firstVerdicts).toStrictEqual({});

    expect(shown.results.first).toMatchObject({
      answerText: null,
      checked: false,
      correctAnswer: "Because it maps chances.",
      savedMistake: false,
    });

    const next = scenarios.act(shown, { type: "continue" });

    expect([getCurrentStep(next)?.id, next.queue]).toStrictEqual(["tip", ["first", "tip", "last"]]);
  });

  it("goes back one screen at a time, showing an answered question's result again", () => {
    const steps = [checkStep("quiz"), explanationStep("a"), explanationStep("b")];

    const atB = play(steps, [
      ...answerCheck("quiz", true),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect(getCurrentStep(atB)?.id).toBe("b");

    const backToA = scenarios.act(atB, { direction: "prev", type: "navigate" });

    expect([getCurrentStep(backToA)?.id, backToA.phase]).toStrictEqual(["a", "playing"]);

    const backToQuiz = scenarios.act(backToA, { direction: "prev", type: "navigate" });

    expect(backToQuiz).toMatchObject({ phase: "feedback", position: 0, reviewing: true });
    expect(backToQuiz.results.quiz?.isCorrect).toBe(true);

    const stillQuiz = scenarios.act(backToQuiz, { direction: "prev", type: "navigate" });

    expect(stillQuiz.position).toBe(0);

    const forward = scenarios.act(stillQuiz, { type: "continue" });

    expect([getCurrentStep(forward)?.id, forward.reviewing]).toStrictEqual(["a", false]);
    expect(forward.firstVerdicts).toStrictEqual({ quiz: true });
  });

  it("goes back from an answered question's result through earlier answered ones, read-only", () => {
    const steps = [checkStep("q1"), explanationStep("tip"), checkStep("q2")];
    const back: LessonPlayerAction = { direction: "prev", type: "navigate" };

    const atResult = play(steps, [
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
    ]);

    expect([atResult.phase, getLessonScreen(atResult).canGoBack]).toStrictEqual(["feedback", true]);

    const atTip = scenarios.act(atResult, back);

    expect([getCurrentStep(atTip)?.id, atTip.phase]).toStrictEqual(["tip", "playing"]);

    const atQ1 = scenarios.act(atTip, back);

    expect(atQ1).toMatchObject({ phase: "feedback", position: 0, reviewing: true });
    expect(getLessonScreen(atQ1).primary).toMatchObject({ action: "continue" });

    const again = playOn(atQ1, [{ type: "continue" }, { type: "continue" }]);

    expect(again).toMatchObject({ phase: "feedback", position: 2, reviewing: true });
    expect([again.answers, again.results]).toStrictEqual([atResult.answers, atResult.results]);
  });

  it("keeps a retried question's answer when the learner goes back past it and returns", () => {
    const steps = [checkStep("quiz"), explanationStep("tip")];
    const back: LessonPlayerAction = { direction: "prev", type: "navigate" };

    const retried = play(steps, [
      ...answerCheck("quiz", false),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("quiz", true, "quiz-retry"),
    ]);

    expect([retried.queue, retried.position, retried.phase]).toStrictEqual([
      ["quiz", "tip", "quiz"],
      2,
      "feedback",
    ]);

    const returned = playOn(retried, [back, back, { type: "continue" }, { type: "continue" }]);

    expect(returned).toMatchObject({ phase: "feedback", position: 2, reviewing: true });

    expect([returned.results.quiz, returned.rounds]).toStrictEqual([
      retried.results.quiz,
      retried.rounds,
    ]);

    const atFirst = playOn(retried, [back, back]);

    expect([atFirst.position, showAttemptInView(atFirst).results.quiz?.isCorrect]).toStrictEqual([
      0,
      false,
    ]);
  });

  it("keeps an unchecked answer when the learner goes back, and shows it again on Next", () => {
    const picked = { kind: "check", optionId: "right" } as const;

    const answered = play(
      [explanationStep("tip"), checkStep("quiz")],
      [{ type: "continue" }, { answer: picked, stepId: "quiz", type: "selectAnswer" }],
    );

    const back = scenarios.act(answered, { direction: "prev", type: "navigate" });

    expect([getCurrentStep(back)?.id, back.answers.quiz]).toStrictEqual(["tip", picked]);

    const again = scenarios.act(back, { type: "continue" });

    expect([getCurrentStep(again)?.id, again.answers.quiz]).toStrictEqual(["quiz", picked]);
    expect(again.rounds).toStrictEqual(answered.rounds);
    expect(getLessonScreen(again).primary).toMatchObject({ disabled: false, label: "check" });
  });

  it("starts a question over only when a checked attempt of it comes back", () => {
    const missed = play(
      [checkStep("quiz"), explanationStep("tip")],
      [...answerCheck("quiz", false), { type: "continue" }],
    );

    const retry = scenarios.act(missed, { type: "continue" });

    expect(getCurrentStep(retry)?.id).toBe("quiz");
    expect([retry.answers.quiz, retry.results.quiz]).toStrictEqual([undefined, undefined]);
    expect(retry.rounds.quiz).toBe((missed.rounds.quiz ?? 0) + 1);
  });

  it("goes back past a retry still to answer, its first attempt shown read-only", () => {
    const steps = [checkStep("quiz"), explanationStep("tip"), summaryStep("end")];
    const back: LessonPlayerAction = { direction: "prev", type: "navigate" };
    const picked = { kind: "check", optionId: "right" } as const;

    const retry = play(steps, [
      ...answerCheck("quiz", false),
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
      { answer: picked, stepId: "quiz", type: "selectAnswer" },
    ]);

    expect([getCurrentStep(retry)?.id, retry.position, retry.phase]).toStrictEqual([
      "quiz",
      3,
      "playing",
    ]);

    const atFirst = playOn(retry, [back, back, back]);

    expect(atFirst).toMatchObject({ phase: "feedback", position: 0, reviewing: true });
    expect(getLessonScreen(atFirst).primary).toMatchObject({ action: "continue" });

    const shown = showAttemptInView(atFirst);

    expect([shown.answers.quiz, shown.results.quiz?.isCorrect]).toStrictEqual([
      { kind: "check", optionId: "wrong" },
      false,
    ]);

    const returned = playOn(atFirst, [
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
    ]);

    expect(returned).toMatchObject({ phase: "playing", position: 3, reviewing: false });
    expect([returned.answers.quiz, returned.results.quiz]).toStrictEqual([picked, undefined]);
    expect(showAttemptInView(returned)).toBe(returned);
    expect(returned.rounds).toStrictEqual(retry.rounds);
  });

  it("goes back from a missed last question that comes straight back", () => {
    const retry = play(
      [explanationStep("tip"), checkStep("quiz")],
      [{ type: "continue" }, ...answerCheck("quiz", false), { type: "continue" }],
    );

    expect([getCurrentStep(retry)?.id, retry.queue]).toStrictEqual([
      "quiz",
      ["tip", "quiz", "quiz"],
    ]);

    const back = scenarios.act(retry, { direction: "prev", type: "navigate" });

    expect(back).toMatchObject({ phase: "feedback", position: 1, reviewing: true });
    expect(showAttemptInView(back).results.quiz?.isCorrect).toBe(false);
    expect(getLessonScreen(back).canGoBack).toBe(true);
  });

  it("brings a first miss back ready to check again after the learner goes back", () => {
    const wrong: LessonPlayerAction = {
      counts: true,
      result: stepResult(false),
      stepId: "order",
      type: "checkResolved",
    };

    const built: LessonPlayerAnswer = { kind: "fillBlank", userAnswers: ["Wrong"] };

    const firstTry = play(
      [explanationStep("tip"), fillBlankStep("order")],
      [{ type: "continue" }, { answer: built, stepId: "order", type: "selectAnswer" }, wrong],
    );

    expect(getLessonScreen(firstTry).primary).toMatchObject({ action: "tryAgain" });

    const back = scenarios.act(firstTry, { direction: "prev", type: "navigate" });

    expect(getLessonScreen(back).segments).toStrictEqual(["current", "wrong"]);

    const again = scenarios.act(back, { type: "continue" });

    expect([again.missedTry, again.answers.order]).toStrictEqual([null, built]);
    expect(getLessonScreen(again).primary).toMatchObject({ action: "check" });
  });

  it("gives a child who only hears the question their first miss back to fix", () => {
    const quiz = quizWithReason("That's a dog.");

    if (quiz.kind !== "check") {
      throw new Error("Not a check");
    }

    const heard = { ...quiz, content: { ...quiz.content, heard: {} } };
    const missed = play([heard, explanationStep("tip")], answerCheck("quiz", false));

    expect(getLessonScreen(missed).primary).toMatchObject({ action: "tryAgain" });

    const fixed = playOn(missed, [{ type: "tryAgain" }, ...answerCheck("quiz", true)]);

    expect([fixed.results.quiz?.isCorrect, fixed.queue]).toStrictEqual([true, ["quiz", "tip"]]);
  });

  it("skips the rest of a skipped activity's screens and goes on from where the learner is", () => {
    const steps = [
      typedAnswerStep("write-1"),
      explanationStep("tip"),
      typedAnswerStep("write-2"),
      summaryStep("end"),
    ];

    const skipped = play(steps, [{ type: "skipWriting" }]);

    expect(skipped.queue).toStrictEqual(["tip", "end"]);
    expect(getCurrentStep(skipped)?.id).toBe("tip");
    expect(skipped.skippedWritingStepIds).toStrictEqual(["write-1", "write-2"]);
    expect(skipped.firstVerdicts).toStrictEqual({});

    expect(skipped.notice).toBe("writingSkipped");
    expect(scenarios.act(skipped, { type: "continue" }).notice).toBeNull();
  });

  it("keeps number questions when the rest of the writing is left out", () => {
    const steps = [typedAnswerStep("write"), numberAnswerStep("count"), summaryStep("end")];
    const skipped = play(steps, [{ type: "skipWriting" }]);

    expect(skipped.queue).toStrictEqual(["count", "end"]);
    expect(getCurrentStep(skipped)?.id).toBe("count");
    expect(skipped.skippedWritingStepIds).toStrictEqual(["write"]);
  });

  it("puts the writing back with Turn back on until the learner moves on", () => {
    const steps = [explanationStep("tip"), typedAnswerStep("write"), summaryStep("end")];
    const skipped = play(steps, [{ opening: true, type: "skipWriting" }]);

    expect(skipped).toMatchObject({ notice: "writingSkipped", position: 0, queue: ["tip", "end"] });

    const restored = scenarios.act(skipped, { type: "skipRestored" });

    expect(restored).toMatchObject({ notice: null, position: 0, queue: ["tip", "write", "end"] });
    expect(restored.skippedWritingStepIds).toStrictEqual([]);

    const movedOn = scenarios.act(skipped, { type: "continue" });

    expect(scenarios.act(movedOn, { type: "skipRestored" })).toBe(movedOn);
  });

  it("keeps today's writing notice and undo when run start reconciles stale progress", () => {
    const steps = [
      checkStep("quiz"),
      typedAnswerStep("write"),
      explanationStep("tip"),
      summaryStep("end"),
    ];

    const resumed = play(steps, [
      { opening: true, type: "skipWriting" },
      runStarted({ answers: [runAnswer("quiz", true)], held: [] }),
    ]);

    expect(resumed.notice).toBe("writingSkipped");
    expect(getCurrentStep(resumed)?.id).toBe("tip");
    expect(resumed.skippedWritingStepIds).toStrictEqual(["write"]);

    const restored = scenarios.act(resumed, { type: "skipRestored" });

    expect(getCurrentStep(restored)?.id).toBe("write");
    expect(restored.queue).toStrictEqual(["quiz", "write", "tip", "end"]);
    expect(restored.skippedWritingStepIds).toStrictEqual([]);
    expect(restored.firstVerdicts).toStrictEqual({ quiz: true });
    expect(restored.run).toMatchObject({ runId: "run", status: "started" });
  });

  it("waits for Finish when writing left out as the lesson opens leaves nothing to do", () => {
    const opened = play([typedAnswerStep("write")], [{ opening: true, type: "skipWriting" }]);

    expect(opened).toMatchObject({ completion: { status: "ready" }, phase: "completed" });
  });

  it("leaves out the speaking screens the learner can't answer and puts them back with Turn back on", () => {
    const steps = [
      spokenAnswerStep("say-1"),
      explanationStep("tip"),
      spokenAnswerStep("say-2"),
      summaryStep("end"),
    ];

    const skipped = play(steps, [{ stepIds: ["say-1", "say-2"], type: "skipSpeaking" }]);

    expect(skipped).toMatchObject({
      notice: "speakingSkipped",
      position: 0,
      queue: ["tip", "end"],
    });

    expect(skipped.skippedWritingStepIds).toStrictEqual([]);
    expect(scenarios.act(skipped, { type: "continue" }).notice).toBeNull();

    const restored = scenarios.act(skipped, { type: "skipRestored" });

    expect(restored).toMatchObject({ notice: null, position: 0 });
    expect(restored.queue).toStrictEqual(["say-1", "tip", "say-2", "end"]);
    expect(restored.unavailableStepIds).toStrictEqual([]);
  });

  it("puts back every speaking screen left out on one screen, but not a dictation left out since", () => {
    const steps = [
      explanationStep("tip"),
      spokenAnswerStep("say-1"),
      typedAnswerStep("dictation"),
      heardInsteadStep("say-2"),
      summaryStep("end"),
    ];

    const skipped = play(steps, [
      { stepIds: ["say-1"], type: "skipSpeaking" },
      { stepIds: ["dictation"], type: "skipSteps" },
      { stepIds: ["say-1", "say-2"], type: "skipSpeaking" },
    ]);

    expect(skipped).toMatchObject({ notice: "speakingSkipped", queue: ["tip", "end"] });

    const restored = scenarios.act(skipped, { type: "skipRestored" });

    expect(restored.queue).toStrictEqual(["tip", "say-1", "say-2", "end"]);
    expect(restored.unavailableStepIds).toStrictEqual(["dictation"]);
  });

  it("doesn't show the speaking notice when nothing ahead was left out", () => {
    const steps = [spokenAnswerStep("say"), explanationStep("tip"), summaryStep("end")];

    const atTip = play(steps, [
      { counts: true, result: stepResult(true), stepId: "say", type: "checkResolved" },
      { type: "continue" },
    ]);

    const skipped = scenarios.act(atTip, { stepIds: ["say"], type: "skipSpeaking" });

    expect(skipped).toMatchObject({ notice: null, position: 1, skipRestore: null });
    expect(skipped.queue).toStrictEqual(["say", "tip", "end"]);
  });

  it("waits for Finish only when speaking left out as the lesson opens leaves nothing to do", () => {
    const steps = [explanationStep("tip"), spokenAnswerStep("say")];

    expect(
      play(steps.slice(1), [{ opening: true, stepIds: ["say"], type: "skipSpeaking" }]),
    ).toMatchObject({ completion: { status: "ready" }, phase: "completed" });

    expect(
      play(steps, [{ type: "continue" }, { stepIds: ["say"], type: "skipSpeaking" }]),
    ).toMatchObject({ completion: { status: "saving" }, phase: "completed" });
  });

  it("keeps today's speaking notice and undo when run start reconciles stale progress", () => {
    const steps = [
      checkStep("quiz"),
      spokenAnswerStep("say"),
      explanationStep("tip"),
      summaryStep("end"),
    ];

    const resumed = play(steps, [
      { opening: true, stepIds: ["say"], type: "skipSpeaking" },
      runStarted({ answers: [runAnswer("quiz", true)], held: [] }),
    ]);

    expect(resumed.notice).toBe("speakingSkipped");
    expect(getCurrentStep(resumed)?.id).toBe("tip");
    expect(resumed.unavailableStepIds).toStrictEqual(["say"]);

    const restored = scenarios.act(resumed, { type: "skipRestored" });

    expect(getCurrentStep(restored)?.id).toBe("say");
    expect(restored.queue).toStrictEqual(["quiz", "say", "tip", "end"]);
    expect(restored.unavailableStepIds).toStrictEqual([]);
  });

  it("leaves out screens that can't be played, the one in view too, and keeps the ones before", () => {
    const steps = [
      explanationStep("tip"),
      typedAnswerStep("numbered"),
      explanationStep("next"),
      summaryStep("end"),
    ];

    const atNumbered = play(steps, [{ type: "continue" }]);
    const left = scenarios.act(atNumbered, { stepIds: ["numbered"], type: "skipSteps" });

    expect(left.queue).toStrictEqual(["tip", "next", "end"]);
    expect(getCurrentStep(left)?.id).toBe("next");
  });

  it("finishes a lesson whose only screens left were skipped", () => {
    const steps = [explanationStep("tip"), typedAnswerStep("write")];

    const done = play(steps, [{ type: "continue" }, { type: "skipWriting" }]);

    expect(done).toMatchObject({ completion: { status: "saving" }, phase: "completed" });
  });

  it("keeps writing skipped when a missing non-writing answer resyncs the same lesson", () => {
    const steps = [checkStep("quiz"), typedAnswerStep("write"), summaryStep("end")];

    const done = play(steps, [
      ...answerCheck("quiz", true),
      { type: "continue" },
      { type: "skipWriting" },
      { type: "continue" },
    ]);

    const resumed = scenarios.act(done, { answers: [], type: "runResynced" });

    expect(getCurrentStep(resumed)?.id).toBe("quiz");
    expect(resumed.queue).toStrictEqual(["quiz", "end"]);
    expect(resumed.skippedWritingStepIds).toStrictEqual(["write"]);
  });

  it("waits for Finish when the last screen disappears without a learner action", () => {
    const done = play(
      [typedAnswerStep("numbered")],
      [{ stepIds: ["numbered"], type: "skipSteps" }],
    );

    expect(done).toMatchObject({ completion: { status: "ready" }, phase: "completed" });

    expect(scenarios.act(done, { type: "completionRetried" })).toMatchObject({
      completion: { status: "saving" },
    });
  });

  it("opens an empty lesson ready to finish, without saving on entry", () => {
    expect(
      createInitialState({ hasMap: false, id: "empty", steps: [], targetLanguage: null }),
    ).toMatchObject({ completion: { status: "ready" }, phase: "completed" });
  });

  it("reveals a worked example one step at a time before moving on", () => {
    const steps = [workedExampleStep("worked"), summaryStep("summary")];

    const shown = [1, 2, 3].map(
      (count) =>
        play(
          steps,
          Array.from({ length: count - 1 }, () => ({ type: "continue" }) as const),
        ).revealed.worked ?? 1,
    );

    expect(shown).toStrictEqual([1, 2, 3]);

    const moved = play(steps, [{ type: "continue" }, { type: "continue" }, { type: "continue" }]);

    expect(getCurrentStep(moved)?.id).toBe("summary");
  });

  it("sends a missed check to the end of the lesson once, fresh", () => {
    const steps = [checkStep("quiz"), explanationStep("e")];

    const missed = play(steps, [
      ...answerCheck("quiz", false),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect(missed.queue).toStrictEqual(["quiz", "e", "quiz"]);

    expect([getCurrentStep(missed)?.id, missed.answers.quiz, missed.results.quiz]).toStrictEqual([
      "quiz",
      undefined,
      undefined,
    ]);

    const missedAgain = play(steps, [
      ...answerCheck("quiz", false),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("quiz", false),
    ]);

    expect(missedAgain.queue).toStrictEqual(["quiz", "e", "quiz"]);
    expect(missedAgain.firstVerdicts).toStrictEqual({ quiz: false });

    expect(scenarios.act(missedAgain, { type: "continue" })).toMatchObject({
      completion: { status: "saving", testedOut: false },
      phase: "completed",
    });
  });

  it("gives a language answer's first miss back on Try again, then shows the answer on the second", () => {
    const wrong: LessonPlayerAction = {
      counts: true,
      result: stepResult(false),
      stepId: "order",
      type: "checkResolved",
    };

    const firstTry = play([fillBlankStep("order"), summaryStep("end")], [wrong]);

    expect(firstTry).toMatchObject({
      missedTry: { isCorrect: false },
      phase: "playing",
      results: {},
    });

    expect(scenarios.act(firstTry, { stepId: "order", type: "checkStarted" })).toBe(firstTry);

    const unlocked = scenarios.act(firstTry, { type: "tryAgain" });

    expect(unlocked.missedTry).toBeNull();

    const secondTry = scenarios.act(unlocked, wrong);

    expect(secondTry).toMatchObject({ missedTry: null, phase: "feedback" });
    expect(secondTry.results.order?.correctAnswer).toBe("Right");
    expect(secondTry.firstVerdicts).toStrictEqual({ order: false });
  });

  it("takes a first miss's verdict away with the learner's first change, as Try again does", () => {
    const wrong: LessonPlayerAction = {
      counts: true,
      result: stepResult(false),
      stepId: "order",
      type: "checkResolved",
    };

    const built: LessonPlayerAnswer = { kind: "fillBlank", userAnswers: ["Wrong"] };

    const firstTry = play(
      [fillBlankStep("order"), summaryStep("end")],
      [{ answer: built, stepId: "order", type: "selectAnswer" }, wrong],
    );

    const other: LessonPlayerAnswer = { kind: "fillBlank", userAnswers: ["Other"] };

    const changed = scenarios.act(firstTry, {
      answer: other,
      stepId: "order",
      type: "selectAnswer",
    });

    expect([changed.missedTry, changed.answers.order]).toStrictEqual([null, other]);
    expect(getLessonScreen(changed).primary).toMatchObject({ action: "check", disabled: false });

    const cleared = scenarios.act(firstTry, {
      answer: null,
      stepId: "order",
      type: "selectAnswer",
    });

    expect([cleared.missedTry, cleared.answers.order]).toStrictEqual([null, undefined]);
    expect(getLessonScreen(cleared).primary).toMatchObject({ action: "check", disabled: true });
  });

  it("asks a line missed both built and said once at the end, in a resumed lesson too", () => {
    const said: PlayableLibraryStep = { ...heardInsteadStep("said"), fromMemory: { tiles: [] } };
    const steps = [builtStep("built"), said, checkStep("quiz")];
    const answer: LessonPlayerAnswer = { arrangedWords: ["The", "cloud"], kind: "reading" };
    const start = { hasMap: false, id: "lesson", steps, targetLanguage: "de" };

    const missed = playOn(scenarios.open(start), [
      { answer, stepId: "built", type: "selectAnswer" },
      verdict("built", false),
      { type: "tryAgain" },
      verdict("built", true),
      { type: "continue" },
      verdict("said", false),
    ]);

    expect(missed.queue).toStrictEqual(["built", "said", "quiz", "built"]);

    const built = (isCorrect: boolean) => ({
      answer,
      answeredAt: ANSWERED_AT,
      isCorrect,
      result: stepResult(isCorrect),
      stepId: "built",
    });

    const tries = [built(false), built(true), { ...built(false), answer: null, stepId: "said" }];

    const resume = (answers: LessonRunAnswers) =>
      scenarios.act(scenarios.open(start), runStarted({ answers, held: [] }));

    expect(resume(tries).queue).toStrictEqual(missed.queue);
    expect(resume([...tries, built(true)]).queue).toStrictEqual(["built", "said", "quiz"]);
  });

  it("brings each missed line of a language lesson back once at its end, one said from memory as tiles", () => {
    const covered: PlayableLibraryStep = {
      ...heardInsteadStep("covered"),
      fromMemory: { tiles: [] },
    };

    const steps = [
      spokenAnswerStep("in-view"),
      covered,
      fillBlankStep("blank"),
      typedAnswerStep("write"),
      checkStep("quiz"),
    ];

    const next: LessonPlayerAction = { type: "continue" };

    const start = scenarios.open({ hasMap: false, id: "lesson", steps, targetLanguage: "de" });

    const reachedEnd = playOn(start, [
      verdict("in-view", false),
      next,
      verdict("covered", false),
      next,
      verdict("blank", false),
      { type: "tryAgain" },
      verdict("blank", true),
      next,
      verdict("write", false),
      next,
      ...answerCheck("quiz", true),
      next,
    ]);

    expect(reachedEnd.queue.slice(steps.length)).toStrictEqual(["covered", "blank", "write"]);
    expect(getLessonScreen(reachedEnd)).toMatchObject({ secondTry: true, step: { id: "covered" } });

    const built: LessonPlayerAnswer = { arrangedWords: ["The", "cloud"], kind: "reading" };

    const again = playOn(reachedEnd, [
      { answer: built, stepId: "covered", type: "selectAnswer" },
      verdict("covered", false),
    ]);

    expect(again).toMatchObject({ missedTry: { isCorrect: false }, phase: "playing" });

    const finished = playOn(again, [
      { type: "tryAgain" },
      verdict("covered", false),
      next,
      verdict("blank", true),
      next,
      verdict("write", true),
      next,
    ]);

    expect(finished).toMatchObject({
      firstVerdicts: { blank: false, covered: false, "in-view": false, quiz: true, write: false },
      phase: "completed",
    });
  });

  it("plays another lesson's screens first and asks a missed one again at the end, without counting it", () => {
    const openers = [fillBlankStep("opener"), checkStep("quiz-opener")];
    const steps = [checkStep("q1"), checkStep("q2"), checkStep("q3")];

    const start = scenarios.open({
      hasMap: false,
      id: "lesson",
      openers,
      steps,
      targetLanguage: "de",
    });

    const inLesson = playOn(start, [
      verdict("opener", false),
      { type: "tryAgain" },
      verdict("opener", false),
      { type: "continue" },
      ...answerCheck("quiz-opener", true),
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      ...answerCheck("q2", true),
    ]);

    expect(getLessonScreen(inLesson)).toMatchObject({ hyperdriveStreak: null });

    const back = playOn(inLesson, [
      { type: "continue" },
      ...answerCheck("q3", true),
      { type: "continue" },
    ]);

    expect(getLessonScreen(back)).toMatchObject({ secondTry: true, step: { id: "opener" } });
    expect(countLessonAnswers(back)).toStrictEqual({ correctCount: 3, incorrectCount: 0 });

    const underWay = scenarios.act(
      start,
      runStarted({ answers: [runAnswer("q1", true)], held: [] }),
    );

    expect(underWay.queue).toStrictEqual(["q1", "q2", "q3"]);
  });

  it("brings a line put right in place back when the learner reopens the lesson, until they answer it there", () => {
    const steps = [fillBlankStep("blank"), checkStep("quiz")];
    const open = () => scenarios.open({ hasMap: false, id: "lesson", steps, targetLanguage: "de" });
    const fixed = [blankAnswer("rent", false), blankAnswer("pay", true, LATER)];
    const quiz = runAnswer("quiz", true, LATER);

    const reopened = scenarios.act(open(), { answers: [...fixed, quiz], type: "unsentPlaced" });

    expect(getLessonScreen(reopened)).toMatchObject({ secondTry: true, step: { id: "blank" } });

    const done = scenarios.act(open(), {
      answers: [...fixed, quiz, blankAnswer("rent", false, LATER)],
      type: "unsentPlaced",
    });

    expect(done).toMatchObject({ phase: "completed", queue: ["blank", "quiz"] });
  });

  it("draws a missed question's return as its own segment and marks it as asked again", () => {
    const missed = play([checkStep("quiz"), summaryStep("end")], answerCheck("quiz", false));

    expect(getLessonScreen(missed)).toMatchObject({
      progress: { current: 1, total: 3 },
      secondTry: false,
      segments: ["wrong", "ahead", "returns"],
    });

    const back = playOn(missed, [{ type: "continue" }, { type: "continue" }]);

    expect(getLessonScreen(back)).toMatchObject({
      secondTry: true,
      segments: ["wrong", "done", "current"],
      step: { id: "quiz" },
    });
  });

  it("marks a part-right miss apart from a wrong one, and counts it as a miss", () => {
    const partRight: LessonPlayerAction = {
      counts: true,
      result: { ...stepResult(false), score: 0.5 },
      stepId: "write",
      type: "checkResolved",
    };

    const state = play([typedAnswerStep("write"), summaryStep("end")], [partRight]);

    expect(getLessonScreen(state).segments).toStrictEqual(["almost", "ahead"]);

    expect(countLessonAnswers(state)).toStrictEqual({ correctCount: 0, incorrectCount: 1 });
  });

  it("reveals a hook's guess without counting it", () => {
    const state = play(
      [hookGuessStep("hook"), explanationStep("e")],
      [
        { answer: { kind: "hook", optionId: "yes" }, stepId: "hook", type: "selectAnswer" },
        { counts: false, result: stepResult(false), stepId: "hook", type: "checkResolved" },
      ],
    );

    expect([state.phase, state.firstVerdicts, state.queue]).toStrictEqual([
      "feedback",
      {},
      ["hook", "e"],
    ]);
  });

  it("has no Continue once a last question is answered, where the lesson can only start again", () => {
    const steps = [hookGuessStep("hook")];
    const asked = createInitialState({ hasMap: false, id: "asks", steps, targetLanguage: null });

    const answered = lessonPlayerReducer(asked, {
      counts: false,
      result: stepResult(false),
      stepId: "hook",
      type: "checkResolved",
    });

    expect(getLessonScreen(asked, { startsAgain: true }).isLast).toBe(false);

    expect(getLessonScreen(answered, { startsAgain: true })).toMatchObject({
      canGoForward: false,
      isLast: true,
    });

    expect(getLessonScreen(answered)).toMatchObject({ canGoForward: true, isLast: false });
  });

  it("waits for the server on a typed answer and lets the learner retry when it fails", () => {
    const steps = [typedAnswerStep("typed")];

    const typed = {
      answer: { kind: "typedAnswer", text: "A map" },
      stepId: "typed",
      type: "selectAnswer",
    } as const;

    const checking = play(steps, [typed, { stepId: "typed", type: "checkStarted" }]);

    expect(checking.phase).toBe("checking");

    const failed = scenarios.act(checking, { stepId: "typed", type: "checkFailed" });

    expect([failed.phase, failed.checkFailed, failed.answers.typed]).toStrictEqual([
      "playing",
      true,
      typed.answer,
    ]);

    const graded = scenarios.act(scenarios.act(failed, { stepId: "typed", type: "checkStarted" }), {
      counts: true,
      result: stepResult(true),
      stepId: "typed",
      type: "checkResolved",
    });

    expect([graded.phase, graded.checkFailed]).toStrictEqual(["feedback", false]);
  });

  it("says why an answer wasn't graded, until the next try", () => {
    const issue = { status: "limitReached", tier: "guest" } as const;

    const refused = play(
      [typedAnswerStep("spoken")],
      [
        { answer: { kind: "typedAnswer", text: "A map" }, stepId: "spoken", type: "selectAnswer" },
        { stepId: "spoken", type: "checkStarted" },
        { issue, stepId: "spoken", type: "checkFailed" },
      ],
    );

    expect([refused.phase, refused.checkFailed, refused.checkIssue]).toStrictEqual([
      "playing",
      true,
      issue,
    ]);

    const retried = scenarios.act(refused, { stepId: "spoken", type: "checkStarted" });
    const failed = scenarios.act(retried, { stepId: "spoken", type: "checkFailed" });

    expect([retried.checkIssue, failed.checkIssue]).toStrictEqual([null, null]);
  });

  it('brings the explanation in front of a question with "Explain first" and marks it helped until it starts over', () => {
    const steps = [
      checkStep("quiz"),
      explanationStep("e1"),
      workedExampleStep("w"),
      checkStep("quiz2"),
    ];

    const state = play(steps, [{ type: "explainFirst" }]);

    expect(state.queue).toStrictEqual(["e1", "w", "quiz", "quiz2"]);
    expect([getCurrentStep(state)?.id, state.helped]).toStrictEqual(["e1", ["quiz"]]);

    const retried = playOn(state, [
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("quiz", false),
      { type: "continue" },
      ...answerCheck("quiz2", true),
      { type: "continue" },
    ]);

    expect([getCurrentStep(retried)?.id, retried.helped]).toStrictEqual(["quiz", []]);

    const noExplanation = play([checkStep("quiz"), checkStep("quiz2")], [{ type: "explainFirst" }]);

    expect(noExplanation.queue).toStrictEqual(["quiz", "quiz2"]);
  });

  it('ends the lesson when "I know this" gets every check right', () => {
    const steps = [
      explanationStep("e"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("quiz2"),
    ];

    const state = play(steps, [
      { type: "knowThis" },
      ...answerCheck("q1", true),
      { type: "continue" },
      ...answerCheck("quiz2", true),
      { type: "continue" },
    ]);

    expect(state).toMatchObject({
      completion: { status: "saving", testedOut: true },
      firstVerdicts: { q1: true, quiz2: true },
      phase: "completed",
    });
  });

  it('returns to the lesson when "I know this" misses a check, which comes back at the end', () => {
    const steps = [
      explanationStep("e"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("quiz2"),
      explanationStep("e3"),
    ];

    const state = play(steps, [
      { type: "knowThis" },
      ...answerCheck("q1", true),
      { type: "continue" },
      ...answerCheck("quiz2", false),
      { type: "continue" },
    ]);

    expect(state).toMatchObject({
      notice: null,
      phase: "playing",
      queue: ["e", "e2", "e3", "quiz2"],
      quickCheck: null,
      retried: ["quiz2"],
    });

    expect(getCurrentStep(state)?.id).toBe("e");
    expect(state.firstVerdicts).toStrictEqual({ q1: true, quiz2: false });

    const retry = play(steps, [
      { type: "knowThis" },
      ...answerCheck("q1", true),
      { type: "continue" },
      ...answerCheck("quiz2", false),
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
      { type: "continue" },
    ]);

    expect([getCurrentStep(retry)?.id, retry.quickCheck, retry.answers.quiz2]).toStrictEqual([
      "quiz2",
      null,
      undefined,
    ]);

    expect(getLessonScreen(retry).canExplainFirst).toBe(false);
  });

  it("keeps a skipped guess and a worked example's revealed steps while an earlier required answer limits the saved place", () => {
    const steps = [
      hookGuessStep("hook"),
      workedExampleStep("example"),
      checkStep("q1"),
      summaryStep("sum"),
    ];

    const before = play(steps, [
      { counts: false, result: stepResult(false), stepId: "hook", type: "checkResolved" },
      { type: "continue" },
      { type: "continue" },
    ]);

    const run = runStarted({ answers: [], held: [] });
    const opened = play(steps, [{ ...run, place: before.localPlace }]);

    expect([getCurrentStep(opened)?.id, opened.revealed.example]).toStrictEqual(["example", 2]);

    const guess = scenarios.act(opened, { direction: "prev", type: "navigate" });

    expect([guess.phase, guess.results.hook?.correctAnswer, guess.answers.hook]).toStrictEqual([
      "feedback",
      "No",
      undefined,
    ]);

    const reached = playOn(before, [
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
    ]);

    const clamped = play(steps, [{ ...run, place: reached.localPlace }]);

    expect([getCurrentStep(clamped)?.id, clamped.phase]).toStrictEqual(["q1", "playing"]);
  });

  it("opens a run the learner comes back to at the first screen still to answer", () => {
    const steps = [
      hookGuessStep("hook"),
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      summaryStep("sum"),
    ];

    const resumed = play(steps, [runStarted({ answers: [runAnswer("q1", false)], held: [] })]);

    expect(resumed).toMatchObject({
      firstVerdicts: { q1: false },
      phase: "playing",
      queue: ["hook", "e1", "q1", "e2", "q2", "sum", "q1"],
      retried: ["q1"],
      run: { runId: "run", status: "started" },
    });

    expect(getCurrentStep(resumed)?.id).toBe("e2");
  });

  it("waits for a deliberate finish on a resumed run with every screen answered", () => {
    const steps = [explanationStep("e1"), checkStep("q1")];
    const answers = [runAnswer("q1", true)];

    const done = play(steps, [runStarted({ answers, held: [] })]);

    expect(done).toMatchObject({ completion: { status: "ready" }, phase: "completed" });

    expect(scenarios.act(done, { type: "completionRetried" })).toMatchObject({
      completion: { status: "saving" },
      phase: "completed",
    });

    const answeredHere = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", false),
      runStarted({ answers, held: [] }),
    ]);

    expect([answeredHere.phase, answeredHere.results.q1?.isCorrect]).toStrictEqual([
      "feedback",
      false,
    ]);

    expect(answeredHere.firstVerdicts).toStrictEqual({ q1: true });
  });

  it("goes back to an answer the server never got instead of saving again and again", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];

    const finished = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
    ]);

    expect(finished.phase).toBe("completed");

    const resynced = scenarios.act(finished, {
      answers: [runAnswer("q1", true)],
      type: "runResynced",
    });

    expect(resynced).toMatchObject({ notice: "answerNotSaved", phase: "playing" });
    expect(getCurrentStep(resynced)?.id).toBe("q2");

    const complete = scenarios.act(finished, {
      answers: [runAnswer("q1", true), runAnswer("q2", true)],
      type: "runResynced",
    });

    expect([complete.phase, complete.completion?.status]).toStrictEqual(["completed", "failed"]);
  });

  it("lands on each screen the run still needs, with its own line, and skips what it has", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("pictured"),
      explanationStep("e3"),
      checkStep("q3"),
      summaryStep("sum"),
    ];

    const finished = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { stepIds: ["pictured"], type: "skipSteps" },
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q3", true),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect(finished.phase).toBe("completed");

    const recovered = scenarios.act(finished, {
      answers: [runAnswer("q3", true)],
      pictures: [{ image: CLOUD_PICTURE, stepId: "pictured" }],
      type: "runResynced",
    });

    expect(recovered).toMatchObject({ notice: "answerNotSaved", phase: "playing" });
    expect(recovered.queue).toStrictEqual(["e1", "q1", "e2", "pictured", "e3", "q3", "sum"]);
    expect(getCurrentStep(recovered)?.id).toBe("q1");

    const reopened = play(steps, [
      {
        ...runStarted({ answers: [runAnswer("q1", true), runAnswer("q3", true)], held: [] }),
        place: recovered.localPlace,
      },
    ]);

    expect([getCurrentStep(reopened)?.id, reopened.notice]).toStrictEqual([
      "pictured",
      "pictureReady",
    ]);

    const back = scenarios.act(recovered, { direction: "prev", type: "navigate" });

    expect([getCurrentStep(back)?.id, back.notice]).toStrictEqual(["e1", null]);

    const again = scenarios.act(back, { type: "continue" });

    expect([getCurrentStep(again)?.id, again.notice]).toStrictEqual(["q1", "answerNotSaved"]);

    const checked = playOn(again, answerCheck("q1", false));

    expect([checked.phase, checked.notice]).toStrictEqual(["feedback", "answerNotSaved"]);

    const answered = scenarios.act(checked, { type: "continue" });

    expect([getCurrentStep(answered)?.id, answered.notice]).toStrictEqual([
      "pictured",
      "pictureReady",
    ]);

    const stillMissing = playOn(answered, [
      { answer: { kind: "check", optionId: "right" }, stepId: "pictured", type: "selectAnswer" },
      { stepId: "pictured", type: "checkStarted" },
      { stepId: "pictured", type: "checkFailed" },
    ]);

    expect(stillMissing.notice).toBe("pictureReady");

    const retry = playOn(stillMissing, [...answerCheck("pictured", true), { type: "continue" }]);

    expect([
      getCurrentStep(retry)?.id,
      retry.position,
      retry.notice,
      retry.results.q1,
    ]).toStrictEqual(["q1", 7, null, undefined]);

    const done = playOn(retry, [...answerCheck("q1", true), { type: "continue" }]);

    expect(done).toMatchObject({ completion: { status: "saving" }, phase: "completed" });
  });

  it("fills the bar with what the run has while a finished lesson comes back to a screen it still needs", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      explanationStep("e3"),
      checkStep("q3"),
      summaryStep("sum"),
    ];

    const finished = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q3", false),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q3", true),
      { type: "continue" },
    ]);

    expect(finished.phase).toBe("completed");

    const recovered = scenarios.act(finished, {
      answers: [runAnswer("q1", true), runAnswer("q3", false)],
      type: "runResynced",
    });

    expect(getCurrentStep(recovered)?.id).toBe("q2");

    expect(getLessonScreen(recovered)).toMatchObject({
      progress: { current: 6, total: 8 },
      segments: ["done", "right", "done", "current", "done", "wrong", "done", "returns"],
    });

    const retry = playOn(recovered, [...answerCheck("q2", true), { type: "continue" }]);

    expect(getLessonScreen(retry)).toMatchObject({
      progress: { current: 7, total: 8 },
      segments: ["done", "right", "done", "right", "done", "wrong", "done", "current"],
    });
  });

  it("keeps the screens Previous goes back over finished", () => {
    const steps = [checkStep("q1"), explanationStep("e1"), checkStep("q2"), summaryStep("sum")];
    const back: LessonPlayerAction = { direction: "prev", type: "navigate" };

    const read = play(steps, [
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      back,
      back,
    ]);

    expect(getLessonScreen(read)).toMatchObject({
      progress: { current: 3, total: 4 },
      segments: ["right", "done", "right", "ahead"],
    });

    const retried = play(steps, [
      ...answerCheck("q1", false),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q1", true),
      back,
      back,
      back,
      back,
    ]);

    expect(getCurrentStep(retried)?.id).toBe("q1");

    expect(getLessonScreen(retried).segments).toStrictEqual([
      "wrong",
      "done",
      "right",
      "done",
      "right",
    ]);
  });

  it('asks every question of "I know this" while a finished lesson comes back to a screen it still needs, and brings back what it missed', () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      summaryStep("sum"),
    ];

    const finished = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", false),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
    ]);

    expect(finished.phase).toBe("completed");

    const recovered = scenarios.act(finished, {
      answers: [runAnswer("q2", false)],
      type: "runResynced",
    });

    expect(getCurrentStep(recovered)?.id).toBe("q1");

    const quickCheck = playOn(recovered, [
      { direction: "prev", type: "navigate" },
      { type: "knowThis" },
    ]);

    expect(getLessonScreen(quickCheck).segments).toStrictEqual(["current", "ahead"]);

    const second = playOn(quickCheck, [...answerCheck("q1", true), { type: "continue" }]);

    expect([getCurrentStep(second)?.id, second.phase]).toStrictEqual(["q2", "playing"]);
    expect(second.quickCheck).not.toBeNull();

    const secondAgain = playOn(second, [
      ...answerCheck("q2", false),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect([getCurrentStep(secondAgain)?.id, secondAgain.phase]).toStrictEqual(["q2", "playing"]);

    const missedFirst = playOn(quickCheck, [...answerCheck("q1", false), { type: "continue" }]);

    expect([missedFirst.queue, missedFirst.results.q2?.isCorrect]).toStrictEqual([
      ["e1", "e2", "q2", "sum", "q2", "q1"],
      false,
    ]);

    const retry = scenarios.act(missedFirst, { type: "continue" });

    expect([getCurrentStep(retry)?.id, retry.position, retry.phase]).toStrictEqual([
      "q2",
      4,
      "playing",
    ]);

    const firstAgain = playOn(retry, [...answerCheck("q2", true), { type: "continue" }]);

    expect([getCurrentStep(firstAgain)?.id, firstAgain.phase, firstAgain.notice]).toStrictEqual([
      "q1",
      "playing",
      null,
    ]);
  });

  it("keeps the opening guess when a finished lesson comes back to a screen it still needs", () => {
    const hook = hookGuessStep("hook");
    const steps = [hook, checkStep("q1"), checkStep("q2")];
    const guess = { kind: "hook", optionId: "no" } as const;
    const revealed = revealGuess({ optionId: "no", step: hook })!;

    const finished = play(steps, [
      { answer: guess, stepId: "hook", type: "selectAnswer" },
      { counts: false, result: revealed, stepId: "hook", type: "checkResolved" },
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
    ]);

    const recovered = scenarios.act(finished, {
      answers: [runAnswer("q1", true)],
      type: "runResynced",
    });

    expect([getCurrentStep(recovered)?.id, recovered.answers.hook]).toStrictEqual(["q2", guess]);
    expect(recovered.results.hook?.isCorrect).toBe(true);
  });

  it("shows a question answered before the learner left as answered when they go back to it", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const resumed = play(steps, [runStarted({ answers: [runAnswer("q1", true)], held: [] })]);

    expect(getCurrentStep(resumed)?.id).toBe("e2");

    const back = scenarios.act(resumed, { direction: "prev", type: "navigate" });

    expect(back).toMatchObject({ phase: "feedback", position: 1, reviewing: true });

    expect([back.answers.q1, back.results.q1?.isCorrect]).toStrictEqual([
      { kind: "check", optionId: "right" },
      true,
    ]);

    expect(getLessonScreen(back).primary).toMatchObject({ label: "continue" });

    const forward = scenarios.act(back, { type: "continue" });

    expect([getCurrentStep(forward)?.id, forward.firstVerdicts]).toStrictEqual([
      "e2",
      { q1: true },
    ]);
  });

  it("shows screens answered after the place a lesson reopens as answered on the way forward", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      typedAnswerStep("typed"),
    ];

    const typed: LessonRunAnswers[number] = {
      answer: { kind: "typedAnswer", text: "A map of chances" },
      answeredAt: ANSWERED_AT,
      isCorrect: true,
      result: { ...stepResult(true), answerText: "A map of chances" },
      stepId: "typed",
    };

    const resumed = play(steps, [runStarted({ answers: [typed], held: [] })]);

    expect(getCurrentStep(resumed)?.id).toBe("e1");

    expect(getLessonScreen(resumed)).toMatchObject({
      progress: { current: 1, total: 4 },
      segments: ["current", "ahead", "ahead", "right"],
    });

    const atTyped = playOn(resumed, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect(atTyped).toMatchObject({ phase: "feedback", reviewing: true });

    expect([getCurrentStep(atTyped)?.id, atTyped.answers.typed]).toStrictEqual([
      "typed",
      typed.answer,
    ]);

    expect(scenarios.act(atTyped, { type: "continue" }).phase).toBe("completed");
  });

  it("still asks a resumed miss again where it comes back and in a quick check", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      summaryStep("sum"),
    ];

    const resumed = play(steps, [runStarted({ answers: [runAnswer("q1", false)], held: [] })]);

    expect([getCurrentStep(resumed)?.id, resumed.queue]).toStrictEqual([
      "e2",
      ["e1", "q1", "e2", "q2", "sum", "q1"],
    ]);

    const quickCheck = scenarios.act(resumed, { type: "knowThis" });

    expect([getCurrentStep(quickCheck)?.id, quickCheck.phase, quickCheck.results.q1]).toStrictEqual(
      ["q1", "playing", undefined],
    );

    const retry = playOn(resumed, [
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
      { type: "continue" },
    ]);

    expect([retry.position, retry.phase, retry.answers.q1, retry.results.q1]).toStrictEqual([
      5,
      "playing",
      undefined,
      undefined,
    ]);
  });

  it("goes back from the map of a resumed lesson to its last question, answered", () => {
    const steps = [explanationStep("e1"), checkStep("q1")];

    const finished = scenarios.act(
      scenarios.open({ hasMap: true, id: "lesson", steps, targetLanguage: null }),
      runStarted({ answers: [runAnswer("q1", false), runAnswer("q1", true)], held: [] }),
    );

    expect([finished.phase, getLessonScreen(finished).canGoBack]).toStrictEqual(["map", true]);

    const back = scenarios.act(finished, { direction: "prev", type: "navigate" });

    expect(back).toMatchObject({ phase: "feedback", position: 1, reviewing: true });
    expect(back.results.q1?.isCorrect).toBe(true);
  });

  it("replaces the page's answers with fresher ones from the run, but not what the learner did", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const miss = runAnswer("q1", false);
    const page = play(steps, [{ answers: [miss], type: "unsentPlaced" }]);

    expect([page.actedOn, page.queue]).toStrictEqual([[], ["e1", "q1", "e2", "q2", "q1"]]);

    const retried = scenarios.act(
      page,
      runStarted({ answers: [miss, runAnswer("q1", true)], held: [] }),
    );

    expect([
      getCurrentStep(retried)?.id,
      retried.queue,
      retried.results.q1?.isCorrect,
    ]).toStrictEqual(["e2", ["e1", "q1", "e2", "q2"], true]);

    const fresher = scenarios.act(
      page,
      runStarted({ answers: [miss, runAnswer("q2", true)], held: [] }),
    );

    expect([fresher.phase, fresher.results.q2?.isCorrect]).toStrictEqual(["playing", true]);

    const draft = { kind: "check", optionId: "right" } as const;

    const drafted = playOn(page, [
      { type: "continue" },
      { answer: draft, stepId: "q2", type: "selectAnswer" },
    ]);

    const kept = scenarios.act(
      drafted,
      runStarted({ answers: [miss, runAnswer("q2", false)], held: [] }),
    );

    expect([getCurrentStep(kept)?.id, kept.answers.q2, kept.results.q2]).toStrictEqual([
      "q2",
      draft,
      undefined,
    ]);
  });

  it("brings in the run's answers for screens the learner hasn't touched, keeping their draft", () => {
    const steps = [checkStep("q1"), explanationStep("e1"), checkStep("q2")];
    const draft = { kind: "check", optionId: "right" } as const;
    const drafted = play(steps, [{ answer: draft, stepId: "q1", type: "selectAnswer" }]);

    const started = scenarios.act(
      drafted,
      runStarted({ answers: [runAnswer("q2", true)], held: [] }),
    );

    expect([getCurrentStep(started)?.id, started.answers.q1, started.results.q1]).toStrictEqual([
      "q1",
      draft,
      undefined,
    ]);

    expect([started.results.q2?.isCorrect, started.firstVerdicts]).toStrictEqual([
      true,
      { q2: true },
    ]);

    const atQ2 = playOn(started, [
      { counts: true, result: stepResult(true), stepId: "q1", type: "checkResolved" },
      { type: "continue" },
      { type: "continue" },
    ]);

    expect([getCurrentStep(atQ2)?.id, atQ2.phase, atQ2.reviewing]).toStrictEqual([
      "q2",
      "feedback",
      true,
    ]);
  });

  it('brings in the run\'s answers while the learner is in "I already know this"', () => {
    const saved = {
      ...runAnswer("typed", true),
      answer: { kind: "typedAnswer", text: "Saved text" } as const,
    };

    const recovered = play(
      [explanationStep("e"), checkStep("q"), typedAnswerStep("typed")],
      [
        { type: "knowThis" },
        runStarted({ answers: [saved], held: [] }),
        ...answerCheck("q", false),
        { type: "continue" },
        { type: "continue" },
      ],
    );

    expect([getCurrentStep(recovered)?.id, recovered.phase]).toStrictEqual(["typed", "feedback"]);
    expect(recovered.answers.typed).toStrictEqual(saved.answer);
  });

  it("counts the run's first verdict on a screen where the learner keeps a draft", () => {
    const corrected = play(
      [checkStep("q1"), explanationStep("e"), checkStep("q2")],
      [
        { answer: { kind: "check", optionId: "right" }, stepId: "q1", type: "selectAnswer" },
        runStarted({ answers: [runAnswer("q1", false)], held: [] }),
        ...answerCheck("q1", true),
      ],
    );

    expect(corrected.firstVerdicts.q1).toBe(false);
    expect(getLessonScreen(corrected).segments[0]).toBe("wrong");
  });

  it("leaves a learner who pressed anything in the player where they are when a late run lands", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const answers = [runAnswer("q1", true)];
    const untouched = scenarios.act(play(steps, []), runStarted({ answers, held: [] }));
    const engaged = play(steps, [{ type: "engaged" }, runStarted({ answers, held: [] })]);

    expect(getCurrentStep(untouched)?.id).toBe("e2");

    expect([getCurrentStep(engaged)?.id, engaged.results.q1?.isCorrect]).toStrictEqual([
      "e1",
      true,
    ]);
  });

  it("keeps the learner on the screen they moved to when a late run has it, before any answer", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const atQ1 = play(steps, [{ type: "continue" }]);

    const kept = scenarios.act(atQ1, runStarted({ answers: [runAnswer("q1", true)], held: [] }));

    expect([getCurrentStep(kept)?.id, kept.phase, kept.rounds.q1]).toStrictEqual([
      "q1",
      "playing",
      atQ1.rounds.q1,
    ]);

    expect(kept.firstVerdicts.q1).toBe(true);
  });

  it("leaves the screen in view as it is when a late run has it, since a canvas may hold unreported work", () => {
    const atQ2 = play(
      [checkStep("q1"), explanationStep("e1"), checkStep("q2"), summaryStep("sum")],
      [...answerCheck("q1", true), { type: "continue" }, { type: "continue" }],
    );

    const kept = scenarios.act(atQ2, runStarted({ answers: [runAnswer("q2", true)], held: [] }));

    expect([getCurrentStep(kept)?.id, kept.phase, kept.rounds.q2]).toStrictEqual([
      "q2",
      "playing",
      atQ2.rounds.q2,
    ]);

    expect([kept.answers.q2, kept.results.q2, kept.firstVerdicts.q2]).toStrictEqual([
      undefined,
      undefined,
      true,
    ]);

    const miss = runAnswer("q1", false);

    const atRetry = play(
      [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")],
      [
        { answers: [miss], type: "unsentPlaced" },
        { type: "continue" },
        ...answerCheck("q2", true),
        { type: "continue" },
      ],
    );

    expect([atRetry.queue, atRetry.position, atRetry.phase]).toStrictEqual([
      ["e1", "q1", "e2", "q2", "q1"],
      4,
      "playing",
    ]);

    const retry = scenarios.act(atRetry, runStarted({ answers: [miss], held: [] }));

    expect(retry).toMatchObject({
      phase: "playing",
      position: 4,
      queue: atRetry.queue,
      retried: ["q1"],
    });

    expect([retry.answers.q1, retry.results.q1]).toStrictEqual([undefined, undefined]);
  });

  it("drops a stale miss and its retry when the run has the right retry, keeping the learner's draft", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      summaryStep("sum"),
    ];

    const miss = runAnswer("q1", false);
    const draft = { kind: "check", optionId: "right" } as const;

    const drafted = play(steps, [
      { answers: [miss], type: "unsentPlaced" },
      { type: "continue" },
      { answer: draft, stepId: "q2", type: "selectAnswer" },
    ]);

    const started = scenarios.act(
      drafted,
      runStarted({ answers: [miss, runAnswer("q1", true, LATER)], held: [] }),
    );

    expect([getCurrentStep(started)?.id, started.answers.q2]).toStrictEqual(["q2", draft]);

    expect([started.results.q1?.isCorrect, started.queue, started.retried]).toStrictEqual([
      true,
      ["e1", "q1", "e2", "q2", "sum"],
      ["q1"],
    ]);
  });

  it("shows a screen's newest answer when this device still holds an older one the run already has", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const miss = runAnswer("q1", false);

    const started = play(steps, [
      runStarted({ answers: [miss, runAnswer("q1", true, LATER)], held: [miss] }),
    ]);

    expect([getCurrentStep(started)?.id, started.queue]).toStrictEqual([
      "e2",
      ["e1", "q1", "e2", "q2"],
    ]);

    expect([started.results.q1?.isCorrect, started.answers.q1]).toStrictEqual([
      true,
      { kind: "check", optionId: "right" },
    ]);
  });

  it("asks a miss once more when this device still holds it after the server saved it", () => {
    const miss = runAnswer("q1", false);
    const steps = [checkStep("q1"), explanationStep("next"), checkStep("q2")];
    const started = play(steps, [runStarted({ answers: [miss], held: [miss] })]);

    expect([started.queue, started.retried]).toStrictEqual([["q1", "next", "q2", "q1"], ["q1"]]);
  });

  it("closes an interrupted correction if the run already has its second miss", () => {
    const miss = blankAnswer("rent", false);

    const state = play(
      [spokenAnswerStep("say"), fillBlankStep("blank"), checkStep("quiz")],
      [
        { answers: [miss], type: "unsentPlaced" },
        { stepIds: ["say"], type: "skipSteps" },
      ],
    );

    expect(getCurrentStep(state)?.id).toBe("blank");
    expect(state.missedTry).toMatchObject({ isCorrect: false });

    const refreshed = scenarios.act(state, runStarted({ answers: [miss, miss], held: [] }));

    expect(refreshed.missedTry).toBeNull();
    expect(getCurrentStep(refreshed)?.id).toBe("quiz");
  });

  it("starts over only the screens whose shown answer a fresher run replaces", () => {
    const steps = [
      checkStep("q1"),
      explanationStep("e1"),
      fillBlankStep("blank"),
      explanationStep("e2"),
      checkStep("q2"),
    ];

    const right = runAnswer("q1", true);

    const miss = blankAnswer("rent", false);

    const reviewing = play(steps, [
      { answers: [right, miss, miss], type: "unsentPlaced" },
      { direction: "prev", type: "navigate" },
    ]);

    expect([getCurrentStep(reviewing)?.id, reviewing.phase]).toStrictEqual(["blank", "feedback"]);

    const refreshed = scenarios.act(
      reviewing,
      runStarted({ answers: [right, miss, blankAnswer("pay", true, LATER)], held: [] }),
    );

    expect([refreshed.answers.blank, refreshed.results.blank?.isCorrect]).toStrictEqual([
      { kind: "fillBlank", userAnswers: ["pay"] },
      true,
    ]);

    expect(refreshed.rounds.blank).not.toBe(reviewing.rounds.blank);
    expect(refreshed.rounds.q1).toBe(reviewing.rounds.q1);
  });

  it("keeps a reviewed screen as it was when a finished lesson comes back to a screen it still needs", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];

    const finished = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { type: "continue" },
      { type: "continue" },
      ...answerCheck("q2", true),
      { type: "continue" },
    ]);

    const recovered = scenarios.act(finished, {
      answers: [runAnswer("q1", true)],
      type: "runResynced",
    });

    expect([getCurrentStep(recovered)?.id, recovered.rounds.q1]).toStrictEqual([
      "q2",
      finished.rounds.q1,
    ]);

    expect(recovered.rounds.q2).not.toBe(finished.rounds.q2);
  });

  it("shows an answer this device still holds with the verdict the device gave it", () => {
    const steps = [checkStep("q1"), explanationStep("e1"), checkStep("q2")];

    const held = toRunAnswers({
      check: {
        answer: { kind: "check", optionId: "wrong" },
        answeredAt: ANSWERED_AT,
        attemptId: "held",
        durationMs: 1000,
        isCorrect: false,
        stepId: "q1",
        usedHelp: false,
      },
      lesson: { id: "lesson", language: "en", steps },
    });

    const placed = play(steps, [{ answers: held, type: "unsentPlaced" }]);
    const back = scenarios.act(placed, { direction: "prev", type: "navigate" });

    expect([getCurrentStep(back)?.id, back.phase, back.answers.q1]).toStrictEqual([
      "q1",
      "feedback",
      { kind: "check", optionId: "wrong" },
    ]);

    expect(back.results.q1).toMatchObject({ correctAnswer: "Right", isCorrect: false });
  });

  it("places a learner who comes back after the answers this device still holds", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      explanationStep("e3"),
      checkStep("q3"),
    ];

    const placed = play(steps, [
      { answers: [runAnswer("q1", true), runAnswer("q2", false)], type: "unsentPlaced" },
    ]);

    expect(placed).toMatchObject({
      firstVerdicts: { q1: true, q2: false },
      queue: ["e1", "q1", "e2", "q2", "e3", "q3", "q2"],
      unsavedAnswers: false,
    });

    expect(getCurrentStep(placed)?.id).toBe("e3");

    const answeredHere = play(steps, [
      { type: "continue" },
      ...answerCheck("q1", true),
      { answers: [runAnswer("q2", false)], type: "unsentPlaced" },
    ]);

    expect(getCurrentStep(answeredHere)?.id).toBe("q1");
  });

  it("keeps a learner on the answer they arrived with when held answers or the run would move them", () => {
    const steps = [checkStep("q1"), explanationStep("e1"), checkStep("q2")];
    const arrivedWith: LessonPlayerAnswer = { kind: "check", optionId: "right" };
    const answered = [runAnswer("q1", true)];

    const placed = play(steps, [
      { answer: arrivedWith, stepId: "q1", type: "selectAnswer" },
      { answers: answered, type: "unsentPlaced" },
    ]);

    const started = scenarios.act(placed, runStarted({ answers: answered, held: [] }));

    expect([getCurrentStep(started)?.id, started.answers]).toStrictEqual([
      "q1",
      { q1: arrivedWith },
    ]);
  });

  it("keeps the learner in place when the run counts the answers still held on the device", () => {
    const steps = [explanationStep("e1"), checkStep("q1"), explanationStep("e2"), checkStep("q2")];
    const held = [runAnswer("q1", false)];
    const placed = play(steps, [{ answers: held, type: "unsentPlaced" }]);

    const started = scenarios.act(placed, runStarted({ answers: [], held }));

    expect(started).toMatchObject({
      position: placed.position,
      queue: placed.queue,
      rounds: placed.rounds,
      run: { carriedStepIds: [], runId: "run", status: "started" },
    });
  });

  it("brings back a miss counted twice because its saved reply was lost, without moving the learner", () => {
    const steps = [
      explanationStep("e1"),
      checkStep("q1"),
      explanationStep("e2"),
      checkStep("q2"),
      summaryStep("sum"),
    ];

    const miss = runAnswer("q1", false);
    const placed = play(steps, [{ answers: [miss, miss], type: "unsentPlaced" }]);
    const reading = scenarios.act(placed, { type: "continue" });

    expect([reading.queue, getCurrentStep(reading)?.id]).toStrictEqual([
      ["e1", "q1", "e2", "q2", "sum"],
      "q2",
    ]);

    const started = scenarios.act(reading, runStarted({ answers: [miss], held: [] }));

    expect(started).toMatchObject({
      position: reading.position,
      queue: ["e1", "q1", "e2", "q2", "sum", "q1"],
      retried: ["q1"],
      rounds: reading.rounds,
    });

    const lastLeft = play(
      [explanationStep("e1"), checkStep("q1")],
      [{ answers: [miss, miss], type: "unsentPlaced" }],
    );

    expect(lastLeft.phase).toBe("completed");

    const retry = scenarios.act(lastLeft, runStarted({ answers: [miss], held: [] }));

    expect([retry.phase, retry.queue, getCurrentStep(retry)?.id]).toStrictEqual([
      "playing",
      ["e1", "q1", "q1"],
      "q1",
    ]);
  });

  it("carries over only the answers the server has from an earlier sitting", () => {
    const earlier = "2026-10-04T10:00:00.000Z";

    const started = play(
      [checkStep("q1"), checkStep("q2")],
      [
        { answers: [runAnswer("q2", true, earlier)], type: "unsentPlaced" },
        runStarted({
          answers: [runAnswer("q1", true, earlier)],
          held: [runAnswer("q2", true, earlier)],
        }),
      ],
    );

    expect(started.run).toMatchObject({ carriedStepIds: ["q1"] });
  });

  it("says answers aren't saved yet from a save that didn't get through until all are saved", () => {
    const failed = play([checkStep("q1")], [{ type: "saveFailed" }]);

    expect(failed.unsavedAnswers).toBe(true);
    expect(scenarios.act(failed, { type: "allSaved" }).unsavedAnswers).toBe(false);
  });

  it("keeps answers still while a screen is being graded or after the end", () => {
    const sent = { kind: "typedAnswer", text: "sent" } as const;

    const checking = play(
      [typedAnswerStep("typed")],
      [
        { answer: sent, stepId: "typed", type: "selectAnswer" },
        { stepId: "typed", type: "checkStarted" },
      ],
    );

    const ignored = scenarios.act(checking, {
      answer: { kind: "typedAnswer", text: "late" },
      stepId: "typed",
      type: "selectAnswer",
    });

    expect(ignored.answers).toStrictEqual({ typed: sent });
  });

  it("adds the server's saved mistake to a verdict given on the device", () => {
    const state = play([checkStep("quiz")], answerCheck("quiz", false));

    const confirmed = scenarios.act(state, {
      attemptId: "quiz-attempt",
      savedMistake: true,
      stepId: "quiz",
      type: "checkConfirmed",
    });

    expect(confirmed.results.quiz).toMatchObject({ savePending: false, savedMistake: true });
  });

  it("adds the server's saved mistake to a miss its retry already set aside", () => {
    const retry = play(
      [explanationStep("tip"), checkStep("quiz")],
      [
        { type: "continue" },
        { answer: { kind: "check", optionId: "wrong" }, stepId: "quiz", type: "selectAnswer" },
        {
          counts: true,
          result: { ...stepResult(false), attemptId: "miss", savePending: true },
          stepId: "quiz",
          type: "checkResolved",
        },
        { type: "continue" },
      ],
    );

    const confirmed = playOn(retry, [
      { attemptId: "miss", savedMistake: true, stepId: "quiz", type: "checkConfirmed" },
      { direction: "prev", type: "navigate" },
    ]);

    expect(showAttemptInView(confirmed).results.quiz).toMatchObject({
      savePending: false,
      savedMistake: true,
    });
  });

  it("keeps a newer answer's verdict when the server's word on an earlier answer comes late", () => {
    const again = play(
      [checkStep("quiz")],
      [
        ...answerCheck("quiz", false, "first"),
        { type: "continue" },
        ...answerCheck("quiz", true, "second"),
      ],
    );

    expect(again.results.quiz?.attemptId).toBe("second");

    const late = scenarios.act(again, {
      attemptId: "first",
      savedMistake: true,
      stepId: "quiz",
      type: "checkConfirmed",
    });

    expect(late.results.quiz).toStrictEqual(again.results.quiz);
  });

  it("tracks the run and the completion as the server answers", () => {
    const hyperdrive = { knownStepIds: [], streak: 2 };

    const done = play(
      [explanationStep("e")],
      [
        { type: "runStarting" },
        { ...runStarted({ answers: [], held: [] }), hyperdrive, runId: "run-1" },
        { type: "continue" },
        { type: "completionFailed" },
        { type: "completionRetried" },
      ],
    );

    expect([done.run, done.completion?.status, done.completion?.failures]).toStrictEqual([
      {
        carriedStepIds: [],
        hyperdrive,
        replay: false,
        runId: "run-1",
        saved: false,
        status: "started",
      },
      "saving",
      1,
    ]);

    expect(scenarios.act(done, { type: "completionFailed" }).completion?.failures).toBe(2);
  });

  it("rewrites the screens in another script in place: answers kept, the open one clean", () => {
    const cyrillic = [
      blank("love", { answer: "љубав", sentence: "Волим љубав." }),
      blank("peace", { answer: "мир", sentence: "Волим мир." }),
    ];

    const latin = [
      blank("love", { answer: "ljubav", sentence: "Volim ljubav." }),
      blank("peace", { answer: "mir", sentence: "Volim mir." }),
    ];

    const answered = play(cyrillic, [
      {
        answer: { kind: "fillBlank", userAnswers: ["љубав"] },
        stepId: "love",
        type: "selectAnswer",
      },
      {
        counts: true,
        result: { ...stepResult(true), answerText: "љубав", feedback: "Волим љубав." },
        stepId: "love",
        type: "checkResolved",
      },
      { type: "continue" },
      {
        answer: { kind: "fillBlank", userAnswers: ["мир"] },
        stepId: "peace",
        type: "selectAnswer",
      },
    ]);

    const rewritten = scenarios.act(answered, { steps: latin, type: "stepsRewritten" });

    expect(getCurrentStep(rewritten)).toStrictEqual(latin[1]);

    expect([
      rewritten.answers,
      rewritten.results.love?.answerText,
      rewritten.results.love?.feedback,
    ]).toStrictEqual([
      { love: { kind: "fillBlank", userAnswers: ["ljubav"] } },
      "ljubav",
      "Volim ljubav.",
    ]);

    expect(scenarios.act(rewritten, { steps: latin, type: "stepsRewritten" })).toBe(rewritten);
  });

  it("rewrites a checked screen's corrections and words to practice, never what was heard", () => {
    const answered = play(
      [blank("hello", { answer: "дан", sentence: "Добар дан." }), explanationStep("next")],
      [
        {
          answer: { kind: "fillBlank", userAnswers: ["дан"] },
          stepId: "hello",
          type: "selectAnswer",
        },
        {
          counts: true,
          result: {
            ...stepResult(true),
            corrections: [{ right: "Добар дан", wrong: "добр дан" }],
            feedback: "Say it to a friend.",
            heard: {
              transcript: "добр дан",
              words: [
                { heard: "добр", status: "different", text: "Добар" },
                { heard: null, status: "correct", text: "дан" },
              ],
              wordsToPractice: [
                {
                  audioUrl: null,
                  heard: "добр",
                  respelling: "DOH-bar",
                  status: "different",
                  text: "Добар",
                  tip: null,
                },
              ],
            },
          },
          stepId: "hello",
          type: "checkResolved",
        },
      ],
    );

    const latin = scenarios.act(answered, {
      steps: [blank("hello", { answer: "dan", sentence: "Dobar dan." }), explanationStep("next")],
      type: "stepsRewritten",
    });

    const result = latin.results.hello;

    expect([
      result?.corrections,
      result?.feedback,
      result?.heard?.transcript,
      result?.heard?.words.map((word) => [word.text, word.heard]),
      result?.heard?.wordsToPractice.map((word) => word.text),
    ]).toStrictEqual([
      [{ right: "Dobar dan", wrong: "добр дан" }],
      "Say it to a friend.",
      "добр дан",
      [
        ["Dobar", "добр"],
        ["dan", null],
      ],
      ["Dobar"],
    ]);

    const back = scenarios.act(latin, {
      steps: [blank("hello", { answer: "дан", sentence: "Добар дан." }), explanationStep("next")],
      type: "stepsRewritten",
    });

    expect(back.results.hello?.feedback).toBe("Say it to a friend.");

    expect(back.results.hello?.corrections).toStrictEqual([
      { right: "Добар дан", wrong: "добр дан" },
    ]);
  });

  it("rewrites each screen's answer from its own words, never a learner-language tile", () => {
    const answered = play(
      [blank("and", { answer: "a", sentence: "Ti a ja." }), explanationStep("next")],
      [
        { answer: { kind: "fillBlank", userAnswers: ["a"] }, stepId: "and", type: "selectAnswer" },
        { counts: true, result: stepResult(true), stepId: "and", type: "checkResolved" },
      ],
    );

    const withEnglish = {
      ...answered,
      answers: {
        ...answered.answers,
        listen: { arrangedWords: ["I", "have", "a", "dog"], kind: "listening" as const },
        other: { kind: "fillBlank" as const, userAnswers: ["a"] },
      },
    };

    const cyrillic = scenarios.act(withEnglish, {
      steps: [blank("and", { answer: "а", sentence: "Ти а ја." }), explanationStep("next")],
      type: "stepsRewritten",
    });

    expect(cyrillic.answers).toStrictEqual({
      and: { kind: "fillBlank", userAnswers: ["а"] },
      listen: { arrangedWords: ["I", "have", "a", "dog"], kind: "listening" },
      other: { kind: "fillBlank", userAnswers: ["a"] },
    });
  });

  it("rewrites a checked pattern table's picked ending in the new script", () => {
    const answered = play(
      [patternTable("ам"), explanationStep("next")],
      [
        {
          answer: { answer: { kind: "assignment", pairs: { "1": "ам" } }, kind: "activity" },
          stepId: "table",
          type: "selectAnswer",
        },
        { counts: true, result: stepResult(true), stepId: "table", type: "checkResolved" },
        { type: "continue" },
      ],
    );

    const rewritten = scenarios.act(answered, {
      steps: [patternTable("am"), explanationStep("next")],
      type: "stepsRewritten",
    });

    expect(rewritten.answers.table).toStrictEqual({
      answer: { kind: "assignment", pairs: { "1": "am" } },
      kind: "activity",
    });
  });

  it("shows the lesson map once every screen, a missed one included, is done, then saves", () => {
    const start = scenarios.open({
      hasMap: true,
      id: "lesson",
      steps: [explanationStep("tip"), checkStep("quiz")],
      targetLanguage: null,
    });

    const onMap = playOn(start, [
      { type: "continue" },
      ...answerCheck("quiz", false),
      { type: "continue" },
      ...answerCheck("quiz", true, "quiz-retry"),
      { type: "continue" },
    ]);

    expect(onMap).toMatchObject({ completion: null, phase: "map" });

    expect(getLessonScreen(onMap).segments).toStrictEqual(["done", "wrong", "right", "current"]);

    const back = scenarios.act(onMap, { direction: "prev", type: "navigate" });

    expect([getCurrentStep(back)?.id, back.phase]).toStrictEqual(["quiz", "feedback"]);
    expect(scenarios.act(back, { type: "continue" }).phase).toBe("map");

    expect(scenarios.act(onMap, { type: "continue" })).toMatchObject({
      completion: { status: "saving" },
      phase: "completed",
    });

    const testedOut = playOn(start, [
      { type: "knowThis" },
      ...answerCheck("quiz", true),
      { type: "continue" },
    ]);

    expect(testedOut).toMatchObject({ completion: { testedOut: true }, phase: "completed" });
  });

  it("opens a run with every screen answered on the map, whose Continue saves", () => {
    const steps = [explanationStep("tip"), checkStep("quiz")];
    const answers = [runAnswer("quiz", true)];

    const onMap = scenarios.act(
      scenarios.open({ hasMap: true, id: "lesson", steps, targetLanguage: null }),
      runStarted({ answers, held: [] }),
    );

    expect(onMap).toMatchObject({ completion: null, phase: "map" });

    const saving = scenarios.act(onMap, { type: "continue" });

    expect(saving).toMatchObject({ completion: { status: "saving" }, phase: "completed" });

    expect(scenarios.act(saving, { answers, type: "runResynced" })).toMatchObject({
      completion: { status: "failed" },
      phase: "completed",
    });
  });

  it("shows Hyperdrive from three new right answers in a row, a known one not counting", () => {
    const steps = ["a", "b", "c", "d"].map((id) => checkStep(id));

    const third = play(steps, [
      { ...runStarted({ answers: [], held: [] }), hyperdrive: { knownStepIds: ["b"], streak: 1 } },
      ...answerCheck("a", true),
      { type: "continue" },
      ...answerCheck("b", true),
      { type: "continue" },
      ...answerCheck("c", true),
    ]);

    expect(getLessonScreen(third).hyperdriveStreak).toBe(3);

    const missed = playOn(third, [{ type: "continue" }, ...answerCheck("d", false)]);

    expect(getLessonScreen(missed).hyperdriveStreak).toBeNull();
  });

  it("offers help at the second question missed in a row, and only there", () => {
    const once = play(
      [checkStep("q1"), checkStep("q2"), checkStep("q3")],
      answerCheck("q1", false),
    );

    expect(getLessonScreen(once).isStruggling).toBe(false);

    const twice = playOn(once, [{ type: "continue" }, ...answerCheck("q2", false)]);

    expect(getLessonScreen(twice).isStruggling).toBe(true);
    expect(getLessonScreen(playOn(twice, [{ type: "continue" }])).isStruggling).toBe(false);
  });

  it("offers help when the second try of one answer is missed too", () => {
    const first = play([fillBlankStep("tiles"), checkStep("q")], answerCheck("tiles", false));

    expect([first.phase, getLessonScreen(first).isStruggling]).toStrictEqual(["playing", false]);

    const second = playOn(first, [{ type: "tryAgain" }, ...answerCheck("tiles", false)]);

    expect([second.phase, getLessonScreen(second).isStruggling]).toStrictEqual(["feedback", true]);
  });

  it("starts counting misses over after a right answer", () => {
    const recovered = play(
      [checkStep("q1"), checkStep("q2"), checkStep("q3")],
      [
        ...answerCheck("q1", false),
        { type: "continue" },
        ...answerCheck("q2", true),
        { type: "continue" },
        ...answerCheck("q3", false),
      ],
    );

    expect(getLessonScreen(recovered).isStruggling).toBe(false);
  });

  it("leaves out a speaking screen heard instead only once the learner can't listen either", () => {
    const steps = [heardInsteadStep("hear"), spokenAnswerStep("say"), summaryStep("end")];
    const cantTalk = play(steps, [{ stepIds: ["say"], type: "skipSpeaking" }]);

    expect([getCurrentStep(cantTalk)?.id, cantTalk.queue]).toStrictEqual(["hear", ["hear", "end"]]);

    const cantListen = scenarios.act(cantTalk, { stepIds: ["hear", "say"], type: "skipSpeaking" });

    expect(cantListen).toMatchObject({ notice: "speakingSkipped", queue: ["end"] });

    const restored = scenarios.act(cantListen, { type: "skipRestored" });

    expect([getCurrentStep(restored)?.id, restored.queue]).toStrictEqual([
      "hear",
      ["hear", "say", "end"],
    ]);
  });

  it("gives an answer built by listening one correction, a lesson opened again included", () => {
    const steps = [heardInsteadStep("hear"), checkStep("next")];
    const built: LessonPlayerAnswer = { arrangedWords: ["cloud", "The"], kind: "listening" };

    const miss: LessonRunAnswers[number] = {
      answer: built,
      answeredAt: ANSWERED_AT,
      isCorrect: false,
      result: stepResult(false),
      stepId: "hear",
    };

    const wrong: LessonPlayerAction = {
      counts: true,
      result: stepResult(false),
      stepId: "hear",
      type: "checkResolved",
    };

    const here = play(steps, [{ answer: built, stepId: "hear", type: "selectAnswer" }, wrong]);
    const again = play(steps, [runStarted({ answers: [miss], held: [] })]);

    for (const state of [here, again]) {
      expect(state).toMatchObject({ missedTry: { isCorrect: false }, phase: "playing" });
      expect([state.answers.hear, state.firstVerdicts]).toStrictEqual([built, { hear: false }]);

      const second = playOn(state, [{ type: "tryAgain" }, wrong]);

      expect(second).toMatchObject({ missedTry: null, phase: "feedback" });
    }

    const corrected = play(steps, [runStarted({ answers: [miss, miss], held: [] })]);

    expect(getCurrentStep(corrected)?.id).toBe("next");
  });

  it("keeps the skip's line and its way back through a first miss", () => {
    const missed = play(
      [typedAnswerStep("write"), fillBlankStep("order")],
      [
        { type: "skipWriting" },
        { counts: true, result: stepResult(false), stepId: "order", type: "checkResolved" },
      ],
    );

    expect(missed).toMatchObject({ missedTry: { isCorrect: false }, notice: "writingSkipped" });
    expect(getCurrentStep(scenarios.act(missed, { type: "skipRestored" }))?.id).toBe("write");
  });

  it("shows a sample answer again after a reopen, until a real answer replaces it", () => {
    const steps = [typedAnswerStep("write"), summaryStep("end")];

    const before = play(steps, [{ stepId: "write", type: "skipWriting" }, { type: "continue" }]);

    const reopened = play(steps, [
      { ...runStarted({ answers: [], held: [] }), place: before.localPlace },
    ]);

    expect([getCurrentStep(reopened)?.id, reopened.skippedWritingStepIds]).toStrictEqual([
      "end",
      ["write"],
    ]);

    const back = scenarios.act(reopened, { direction: "prev", type: "navigate" });

    expect(back.results.write).toMatchObject({ checked: false, correctAnswer: expect.any(String) });

    const written: LessonRunAnswers[number] = {
      answer: { kind: "typedAnswer", text: "It maps chances" },
      answeredAt: ANSWERED_AT,
      isCorrect: true,
      result: stepResult(true),
      stepId: "write",
    };

    const answered = scenarios.act(reopened, {
      ...runStarted({ answers: [written], held: [] }),
      place: before.localPlace,
    });

    expect([answered.skippedWritingStepIds, answered.firstVerdicts]).toStrictEqual([
      [],
      { write: true },
    ]);
  });

  it("leaves out the screens a run no longer needs, and fails a finish that misses only one left out here", () => {
    const steps = [explanationStep("tip"), checkStep("old"), checkStep("quiz")];

    const started = play(steps, [
      { ...runStarted({ answers: [], held: [] }), optionalStepIds: ["old"] },
    ]);

    expect(started.queue).toStrictEqual(["tip", "quiz"]);

    const finished = playOn(started, [
      { stepIds: ["quiz"], type: "skipSteps" },
      { type: "continue" },
    ]);

    expect(scenarios.act(finished, { answers: [], type: "runResynced" })).toMatchObject({
      completion: { status: "failed" },
      phase: "completed",
    });
  });

  it("keeps speaking left out when a missing answer resyncs the same lesson", () => {
    const done = play(
      [checkStep("quiz"), spokenAnswerStep("say"), summaryStep("end")],
      [
        ...answerCheck("quiz", true),
        { type: "continue" },
        { stepIds: ["say"], type: "skipSpeaking" },
        { type: "continue" },
      ],
    );

    const resumed = scenarios.act(done, { answers: [], type: "runResynced" });

    expect([resumed.queue, resumed.unavailableStepIds]).toStrictEqual([["quiz", "end"], ["say"]]);
  });

  it("rewrites the first attempt a retry set aside, and keeps a right retry", () => {
    const miss: LessonPlayerAction = {
      counts: true,
      result: { ...stepResult(false), feedback: "То је лав." },
      stepId: "quiz",
      type: "checkResolved",
    };

    const retry = play(
      [quizWithReason("То је лав."), summaryStep("end")],
      [
        { answer: { kind: "check", optionId: "wrong" }, stepId: "quiz", type: "selectAnswer" },
        miss,
        { type: "continue" },
        { type: "continue" },
      ],
    );

    const steps = [quizWithReason("To je lav."), summaryStep("end")];

    const first = playOn(retry, [
      { steps, type: "stepsRewritten" },
      { direction: "prev", type: "navigate" },
      { direction: "prev", type: "navigate" },
    ]);

    expect(showAttemptInView(first).results.quiz?.feedback).toBe("To je lav.");

    const kept = playOn(retry, [
      ...answerCheck("quiz", true, "retry"),
      { steps, type: "stepsRewritten" },
    ]);

    expect(kept.results.quiz).toMatchObject({ attemptId: "retry", isCorrect: true });
    expect(kept.answers.quiz).toStrictEqual({ kind: "check", optionId: "right" });
  });

  it("gives the Apple and Android apps the same lessons to replay", async () => {
    await expect(scenarios.toJson()).toMatchFileSnapshot("./lesson-scenarios-native-fixtures.json");
  });
});
