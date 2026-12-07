import {
  type OnboardingAnswerInput,
  type OnboardingStep,
  type OnboardingView,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { describe, expect, it } from "vitest";
import {
  EMPTY_QUEUE,
  type FlowState,
  answerStep,
  failAnswer,
  findAnswerToSend,
  getStepsAhead,
  goBack,
  isWaitingForAnswers,
  markSending,
  openStep,
  refuseAnswer,
  retryAnswers,
  saveAnswer,
} from "./answered-step";

function viewWith(steps: OnboardingStep[], goalId = "goal"): OnboardingView {
  return { goal: { id: goalId }, steps } as unknown as OnboardingView;
}

function start(steps: OnboardingStep[]): FlowState {
  return { current: steps[0] ?? "plan", history: [], queue: EMPTY_QUEUE, view: viewWith(steps) };
}

const SKIP: OnboardingAnswerInput = { forever: false, question: "skipProfile" };

function answer(state: FlowState, input: OnboardingAnswerInput, waits = false): FlowState {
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

const level = { level: "basic", question: "level" } as const;

describe("answering moves on before the answer is saved", () => {
  it("shows the next question at once and keeps the answer on its way", () => {
    const answered = answer(start(["level", "studies", "watch", "schedule"]), level);

    expect(answered.current).toBe("studies");
    expect(answered.history).toStrictEqual(["level"]);
    expect(answered.queue.answers.map((queued) => queued.step)).toStrictEqual(["level"]);
    expect(getStepsAhead(answered)).toStrictEqual(["studies", "watch", "schedule"]);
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
    const skipped = answer(start(["studies", "watch", "listen", "buddy", "schedule"]), SKIP);

    expect(skipped.current).toBe("buddy");
  });
});

describe("answers that change the questions ahead", () => {
  it("asks the role a work purpose adds, at the first move after its reply lists it", () => {
    const work = { purpose: "work", question: "purpose" } as const;
    const onLevel = answer(start(["purpose", "level", "targetDate", "schedule"]), work);
    const saved = saveNext(onLevel, ["level", "role", "targetDate", "schedule"]);

    expect(answer(saved, level).current).toBe("role");
  });

  it("keeps a gate waiting while answers before it are on their way, then opens where the steps say", () => {
    const onPlacement = answer(start(["level", "placement", "schedule"]), {
      level: "none",
      question: "level",
    });

    expect(onPlacement.current).toBe("placement");
    expect(isWaitingForAnswers(onPlacement)).toBe(true);

    const saved = saveNext(onPlacement, ["schedule"]);

    expect(saved.current).toBe("schedule");
    expect(isWaitingForAnswers(saved)).toBe(false);
  });

  it("keeps an answer that decides what follows on its screen until it's saved", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "schedule"]), reason, true);

    expect(waiting.current).toBe("reason");
    expect(answer(waiting, level)).toStrictEqual(waiting);

    const saved = saveNext(waiting, ["level", "schedule"]);

    expect(saved.current).toBe("level");
    expect(saved.history).toStrictEqual(["reason"]);
  });

  it("goes on at the other goal when the answer moved the goal", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "schedule"]), reason, true);
    const moved = saveNext(waiting, ["target", "level", "schedule"], "exam");

    expect(moved.current).toBe("target");
    expect(moved.history).toStrictEqual([]);
    expect(moved.view.goal.id).toBe("exam");
  });
});

describe("a save that doesn't land", () => {
  it("replaces a failed waiting answer with the correction and waits for that to save", () => {
    const reason = { question: "reason", reason: "certificate" } as const;
    const waiting = answer(start(["reason", "level", "schedule"]), reason, true);
    const sent = findAnswerToSend(waiting.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: waiting }));
    const correction = { question: "reason", reason: "travel" } as const;

    const corrected = answer(failed, correction, true);
    const next = findAnswerToSend(corrected.queue);

    expect(corrected.current).toBe("reason");
    expect(next?.input).toStrictEqual(correction);
    expect(corrected.queue.answers).toHaveLength(1);
    expect(corrected.queue.waitingOn).toBe(next?.id);
    expect(saveNext(corrected, ["level", "schedule"]).current).toBe("level");
  });

  it("lets the learner go Back from a failed waiting answer and answer there", () => {
    const choice = { choices: null, question: "examChoice" } as const;
    const onChoice = answer(start(["level", "examChoice", "schedule"]), level);
    const waiting = answer(onChoice, choice, true);
    const sent = findAnswerToSend(waiting.queue);
    const failed = failAnswer(markSending({ id: sent?.id ?? 0, state: waiting }));

    const back = goBack(failed);
    const advanced = { level: "advanced", question: "level" } as const;
    const corrected = answer(back, advanced);

    expect(back.current).toBe("level");
    expect(back.queue.waitingOn).toBeNull();
    expect(corrected.current).toBe("schedule");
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
    const schedule = { dailyMinutes: 5, question: "schedule" } as const;
    const onPlan = answer(start(["schedule"]), schedule);
    const sent = findAnswerToSend(onPlan.queue);

    const refused = refuseAnswer({
      dayTooShort: { goals: 2, minutes: 10 },
      id: sent?.id ?? 0,
      state: markSending({ id: sent?.id ?? 0, state: onPlan }),
    });

    expect(refused.current).toBe("schedule");

    expect(refused.queue.refused).toMatchObject({
      dayTooShort: { goals: 2, minutes: 10 },
      input: schedule,
    });

    const fixed = answer(refused, { dailyMinutes: 20, question: "schedule" });

    expect(fixed.current).toBe("plan");
    expect(fixed.queue.refused).toBeNull();
  });

  it("sends a purpose the learner went Back to past a refused time, and moves on once it saves", () => {
    const work = { purpose: "work", question: "purpose" } as const;
    const onSchedule = saveNext(answer(start(["purpose", "schedule"]), work, true), ["schedule"]);
    const out = answer(onSchedule, { dailyMinutes: 5, question: "schedule" });
    const sent = findAnswerToSend(out.queue);

    const refused = refuseAnswer({
      dayTooShort: { goals: 2, minutes: 10 },
      id: sent?.id ?? 0,
      state: markSending({ id: sent?.id ?? 0, state: out }),
    });

    const overview = { purpose: "overview", question: "purpose" } as const;
    const purposeAgain = answer(goBack(refused), overview, true);

    expect(purposeAgain.current).toBe("purpose");
    expect(findAnswerToSend(purposeAgain.queue)?.input).toStrictEqual(overview);
    expect(saveNext(purposeAgain, ["schedule"]).current).toBe("schedule");
  });

  it("shows a refused time question again while an answer after it waits", () => {
    const schedule = { dailyMinutes: 5, question: "schedule" } as const;
    const onTarget = answer(start(["schedule", "targetDate"]), schedule);
    const behind = answer(onTarget, { question: "targetDate", targetDate: null });
    const sent = findAnswerToSend(behind.queue);

    const refused = refuseAnswer({
      dayTooShort: { goals: 2, minutes: 10 },
      id: sent?.id ?? 0,
      state: markSending({ id: sent?.id ?? 0, state: behind }),
    });

    expect(refused.current).toBe("schedule");
    expect(refused.queue.answers).toHaveLength(1);
    expect(isWaitingForAnswers(refused)).toBe(false);
  });

  it("asks a refused question again after Back, and sends nothing after it until it's answered", () => {
    const overview = { purpose: "overview", question: "purpose" } as const;

    const onBuddy = answer(
      answer(start(["purpose", "level", "buddy", "schedule"]), overview),
      level,
    );

    const savedPurpose = saveNext(onBuddy, ["level", "buddy", "schedule"]);
    const sent = findAnswerToSend(savedPurpose.queue);

    const refused = refuseAnswer({
      id: sent?.id ?? 0,
      state: markSending({ id: sent?.id ?? 0, state: savedPurpose }),
    });

    expect(refused.current).toBe("level");

    const purposeAgain = answer(goBack(refused), overview);

    expect(purposeAgain.current).toBe("level");
    expect(findAnswerToSend(purposeAgain.queue)).toBeNull();

    const levelAgain = answer(purposeAgain, level);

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

  it("returns to the time question after a date opened from it, without adding to Back", () => {
    const onSchedule: FlowState = {
      current: "schedule",
      history: ["targetDate", "level"],
      queue: EMPTY_QUEUE,
      view: viewWith(["schedule"]),
    };

    const opened = openStep({ state: onSchedule, step: "targetDate" });
    const answered = answer(opened, { question: "targetDate", targetDate: null });

    expect(answered.current).toBe("schedule");
    expect(answered.history).toStrictEqual(["targetDate", "level"]);
  });
});
