import {
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { describe, expect, it } from "vitest";
import { type OnboardingAnswer } from "../onboarding-actions";
import {
  EMPTY_QUEUE,
  type FlowState,
  answerStep,
  askRequired,
  failAnswer,
  findAnswerToSend,
  findGivenAnswer,
  getShownCountry,
  getStepsAhead,
  goBack,
  isWaitingForAnswers,
  markSending,
  refuseAnswer,
  retryAnswers,
  saveAnswer,
} from "./answered-step";
import { readStepsAgain } from "./opened-steps";

function viewWith(steps: OnboardingStep[], goalId = "goal"): OnboardingView {
  return {
    goal: { details: {}, id: goalId, language: "en" },
    required: [],
    steps,
  } as unknown as OnboardingView;
}

function start(steps: OnboardingStep[]): FlowState {
  return { current: steps[0] ?? "plan", history: [], queue: EMPTY_QUEUE, view: viewWith(steps) };
}

const SKIP: OnboardingAnswer = { forever: false, question: "skipProfile" };

function answer(state: FlowState, input: OnboardingAnswer, waits = false): FlowState {
  return answerStep({ input, state, step: state.current, waits });
}

/** Sends the oldest answer and saves it with the steps the server would list after it. */
function saveNext(state: FlowState, steps: OnboardingStep[], goalId = "goal"): FlowState {
  const next = findAnswerToSend(state.queue);

  if (!next) {
    throw new Error("Nothing to send");
  }

  return saveAnswer({
    id: next.id,
    state: markSending({ id: next.id, state }),
    view: viewWith(steps, goalId),
  });
}

function refuseNext(state: FlowState): FlowState {
  const next = findAnswerToSend(state.queue);

  if (!next) {
    throw new Error("Nothing to send");
  }

  return refuseAnswer({ id: next.id, state: markSending({ id: next.id, state }) });
}

const level = { level: "basic", question: "level" } as const;

const FAR_DATE = { question: "targetDate", targetDate: "2199-01-01" } as const;

describe("answering moves on before the answer is saved", () => {
  it("shows the next question at once and keeps the answer on its way", () => {
    const answered = answer(start(["level", "studies", "watch", "plan"]), level);

    expect(answered.current).toBe("studies");
    expect(answered.history).toStrictEqual(["level"]);
    expect(answered.queue.answers.map((queued) => queued.step)).toStrictEqual(["level"]);
    expect(getStepsAhead(answered)).toStrictEqual(["studies", "watch", "plan"]);
  });

  it("sends one answer at a time, in the order they were given", () => {
    const twice = answer(answer(start(["level", "studies", "watch"]), level), SKIP);
    const first = findAnswerToSend(twice.queue);

    expect(first?.step).toBe("level");
    expect(findAnswerToSend(markSending({ id: first?.id ?? 0, state: twice }).queue)).toBeNull();
  });

  it("answers a screen once when it's pressed twice", () => {
    const once = answer(start(["level", "studies"]), level);
    const again = answerStep({ input: level, state: once, step: "level" });

    expect(again).toStrictEqual(once);
  });

  it("never moves the screen the learner is on when an earlier answer is saved", () => {
    const onWatch = answer(answer(start(["level", "studies", "watch", "listen"]), level), SKIP);
    const saved = saveNext(onWatch, ["studies", "watch", "listen"]);

    expect(saved.current).toBe(onWatch.current);
    expect(saved.view.steps).toStrictEqual(["studies", "watch", "listen"]);
  });

  it("skips every question about the learner with Skip all", () => {
    const skipped = answer(start(["studies", "watch", "listen", "buddy", "plan"]), SKIP);

    expect(skipped.current).toBe("buddy");
  });
});

describe("answers that change the questions ahead", () => {
  it("takes the learner waiting for lesson 1 to a required question found meanwhile, Back only", () => {
    const waiting = start(["plan"]);
    const asked = askRequired({ required: ["examChoice"], state: waiting });

    expect(asked).toMatchObject({ current: "examChoice", view: { required: ["examChoice"] } });
    expect(asked.view.steps).toStrictEqual(["examChoice", "plan"]);

    const onQuestion = start(["level", "plan"]);

    expect(askRequired({ required: ["examChoice"], state: onQuestion }).current).toBe("level");
  });

  it("keeps a gate waiting while answers before it are on their way, then opens where the steps say", () => {
    const onPlacement = answer(start(["level", "placement", "plan"]), {
      level: "none",
      question: "level",
    });

    expect(onPlacement.current).toBe("placement");
    expect(isWaitingForAnswers(onPlacement)).toBe(true);

    const saved = saveNext(onPlacement, ["plan"]);

    expect(saved.current).toBe("plan");
    expect(isWaitingForAnswers(saved)).toBe(false);
  });

  it("keeps an answer that decides what follows on its screen until it's saved", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "plan"]), reason, true);

    expect(waiting.current).toBe("reason");
    expect(answer(waiting, level)).toStrictEqual(waiting);

    const saved = saveNext(waiting, ["level", "plan"]);

    expect(saved.current).toBe("level");
    expect(saved.history).toStrictEqual(["reason"]);
  });

  it("goes on at the other goal when the answer moved the goal", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "plan"]), reason, true);
    const moved = saveNext(waiting, ["target", "level", "plan"], "exam");

    expect(moved.current).toBe("target");
    expect(moved.history).toStrictEqual([]);
    expect(moved.view.goal.id).toBe("exam");
  });
});

describe("a save that doesn't land", () => {
  it("replaces a failed waiting answer with the correction and waits for that to save", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "plan"]), reason, true);
    const sent = findAnswerToSend(waiting.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: waiting }));
    const correction = { question: "reason", reason: "travel" } as const;

    const corrected = answer(failed, correction, true);
    const next = findAnswerToSend(corrected.queue);

    expect(corrected.current).toBe("reason");
    expect(next?.input).toStrictEqual(correction);
    expect(corrected.queue.answers).toHaveLength(1);
    expect(corrected.queue.waitingOn).toBe(next?.id);
    expect(saveNext(corrected, ["level", "plan"]).current).toBe("level");
  });

  it("lets the learner go Back from a failed waiting answer and answer there", () => {
    const choice = { choices: null, question: "examChoice" } as const;
    const onChoice = answer(start(["level", "examChoice", "plan"]), level);
    const waiting = answer(onChoice, choice, true);
    const sent = findAnswerToSend(waiting.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: waiting }));

    const back = goBack(failed);
    const advanced = { level: "advanced", question: "level" } as const;
    const corrected = answer(back, advanced);

    expect(back.current).toBe("level");
    expect(back.queue.waitingOn).toBeNull();
    expect(corrected.current).toBe("plan");
    expect(corrected.queue.answers.map((queued) => queued.input)).toStrictEqual([choice, advanced]);
  });

  it("keeps the learner where they are and sends nothing until they try again", () => {
    const onStudies = answer(start(["level", "studies", "watch"]), level);
    const sent = findAnswerToSend(onStudies.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: onStudies }));

    expect(failed.current).toBe("studies");
    expect(findAnswerToSend(failed.queue)).toBeNull();
    expect(findAnswerToSend(retryAnswers(failed).queue)?.step).toBe("level");
  });

  it("sends again when the learner answers the next question", () => {
    const onStudies = answer(start(["level", "studies", "watch"]), level);
    const sent = findAnswerToSend(onStudies.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: onStudies }));
    const next = answer(failed, SKIP);

    expect(findAnswerToSend(next.queue)?.step).toBe("level");
  });

  it("brings a refused answer's question back, and holds the answers after it until it's answered again", () => {
    const onStudies = answer(start(["targetDate", "studies", "plan"]), FAR_DATE);
    const behind = answer(onStudies, SKIP);
    const refused = refuseNext(behind);

    expect(refused.current).toBe("targetDate");
    expect(refused.queue.refused).toMatchObject({ input: FAR_DATE });
    expect(refused.queue.answers).toHaveLength(1);
    expect(findAnswerToSend(refused.queue)).toBeNull();

    const fixed = answer(refused, { question: "targetDate", targetDate: null });

    expect(fixed.current).toBe("plan");
    expect(fixed.queue.refused).toBeNull();
    expect(findAnswerToSend(fixed.queue)?.step).toBe("targetDate");
  });

  it("sends a country the learner went Back to past a refused date, and moves on once it saves", () => {
    const brazil = { country: "BR", question: "contentCountry" } as const;
    const portugal = { country: "PT", question: "contentCountry" } as const;

    const onDate = saveNext(answer(start(["contentCountry", "targetDate"]), brazil, true), [
      "targetDate",
    ]);

    const refused = refuseNext(answer(onDate, FAR_DATE));
    const countryAgain = answer(goBack(refused), portugal, true);

    expect(countryAgain.current).toBe("contentCountry");
    expect(findAnswerToSend(countryAgain.queue)?.input).toStrictEqual(portugal);
    expect(saveNext(countryAgain, ["targetDate"]).current).toBe("targetDate");
  });

  it("asks a refused question again after Back, and sends nothing after it until it's answered", () => {
    const country = { country: "BR", question: "contentCountry" } as const;

    const onBuddy = answer(
      answer(start(["contentCountry", "level", "buddy", "plan"]), country),
      level,
    );

    const savedCountry = saveNext(onBuddy, ["level", "buddy", "plan"]);
    const sent = findAnswerToSend(savedCountry.queue);

    const refused = refuseAnswer({
      id: sent?.id ?? 0,
      state: markSending({ id: sent?.id ?? 0, state: savedCountry }),
    });

    expect(refused.current).toBe("level");

    const countryAgain = answer(goBack(refused), country);

    expect(countryAgain.current).toBe("level");
    expect(findAnswerToSend(countryAgain.queue)).toBeNull();

    const levelAgain = answer(countryAgain, level);

    expect(levelAgain.current).toBe("buddy");
    expect(findAnswerToSend(levelAgain.queue)?.step).toBe("level");
  });
});

describe("going back", () => {
  it("opens the earlier screen at once while its answer is on its way, and answering it again replaces it", () => {
    const onStudies = answer(start(["level", "studies", "watch"]), level);
    const back = goBack(onStudies);

    expect(back.current).toBe("level");

    const again = answer(back, { level: "advanced", question: "level" });

    expect(again.current).toBe("studies");
    expect(again.queue.answers).toMatchObject([{ input: { level: "advanced" }, step: "level" }]);
  });

  it("queues a new answer behind the one already out", () => {
    const onStudies = answer(start(["level", "studies", "watch"]), level);
    const sent = findAnswerToSend(onStudies.queue);
    const out = markSending({ id: sent?.id ?? 0, state: onStudies });
    const again = answer(goBack(out), { level: "advanced", question: "level" });

    expect(again.queue.answers.map((queued) => queued.input)).toStrictEqual([
      level,
      { level: "advanced", question: "level" },
    ]);
  });

  it("reopens a saved question on the learner's latest answer, until setup moves to another goal", () => {
    const country = { country: "BR", question: "contentCountry" } as const;
    const waiting = answer(start(["contentCountry", "level"]), country, true);
    const onLevel = saveNext(waiting, ["level"]);

    expect(onLevel.current).toBe("level");
    expect(findGivenAnswer(goBack(onLevel).queue.given, "contentCountry")).toStrictEqual(country);

    const moved = saveNext(answer(onLevel, level), ["level"], "other-goal");

    expect(moved.queue.given).toStrictEqual([]);
  });
});

describe(getShownCountry, () => {
  it("keeps the latest country on Back while an earlier pick saves, including a later Skip", () => {
    const first = answer(start(["contentCountry", "level"]), {
      country: "PT",
      question: "contentCountry",
    });

    const back = goBack(markSending({ id: 1, state: first }));

    expect(getShownCountry(back).picked).toStrictEqual({ code: "PT", name: "Portugal" });

    const changed = answer(back, { country: "BR", question: "contentCountry" });
    const saved = saveAnswer({ id: 1, state: changed, view: viewWith(["level"]) });

    expect(getShownCountry(goBack(saved)).picked).toStrictEqual({ code: "BR", name: "Brazil" });

    const skipped = answer(goBack(saved), { country: null, question: "contentCountry" });

    expect(getShownCountry(goBack(skipped)).picked).toBeNull();
  });
});

describe(readStepsAgain, () => {
  const lastRead = viewWith(["watch"]);

  it("keeps the plan open when the page catches up with the last answer", () => {
    const state = saveNext(answer(start(["watch"]), SKIP), ["plan"]);

    expect(readStepsAgain({ lastRead, state, view: viewWith(["plan"]) })).toBe(state);
  });

  it("never brings an answered question back from a page read before its answer", () => {
    const state = saveNext(answer(start(["watch"]), SKIP), ["plan"]);

    expect(readStepsAgain({ lastRead, state, view: viewWith(["watch"]) })).toBe(state);
  });

  it("leaves a question kept on screen once the setup was finished elsewhere", () => {
    const state = readStepsAgain({ lastRead, state: start(["watch"]), view: viewWith(["plan"]) });

    expect(state.current).toBe("plan");
  });
});
