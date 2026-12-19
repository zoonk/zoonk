import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { type SpokenAnswerGrade } from "@zoonk/core/library/language/spoken-answer-contract";
import { type MistakePracticeAnswerResult } from "@zoonk/core/mistakes/answer-mistake-practice";
import { type FinishMistakePracticeResult } from "@zoonk/core/mistakes/finish-mistake-practice";
import { type MistakePracticeResult } from "@zoonk/core/mistakes/get-mistake-practice";
import { type QuestionAnswer } from "@zoonk/core/sessions/contract";
import { type TaskSegment } from "../_components/task-header";
import { type SpokenDispute, isDisputed, openSpokenDispute } from "../speech/spoken-dispute";
import { type AnswerSender, isIdeaFirst, isUnchangedAnswer } from "./drill/drill-types";

export type PracticeBatch = Pick<
  Extract<MistakePracticeResult, { status: "ready" }>,
  "practice" | "progress" | "roundId"
>;
type PracticeEntry = PracticeBatch["practice"][number];

export type PracticeAnswer = QuestionAnswer | LessonStepAnswer;

/**
 * `attemptId` stays the same when an answer is sent again, so the server records one answer per
 * question. A question's answer sends back its entry's `showing`, the order its options were in.
 */
export type MistakePracticeAnswer = {
  answer: PracticeAnswer;
  attemptId: string;
  durationMs: number;
  mistakeId: string;
  roundId: string;
  runAnswerIds: string[];
  practiceRetry?: boolean;
  usedHelp?: boolean;
} & ({ itemId: string; showing: string } | { stepId: string });

export type MistakePracticeFeedback =
  | Extract<MistakePracticeAnswerResult, { status: "ready" }>["feedback"]
  | null;

export type MistakePracticeSummary = Extract<
  FinishMistakePracticeResult,
  { status: "ready" }
>["result"];

export type PracticeStep = {
  entry: PracticeEntry;
  firstOfEntry: boolean;
  question: PracticeEntry["questions"][number] | null;
  lesson: PracticeEntry["lesson"];
};

/** What an answer to the step in view sends: a lesson screen by its id, a question with the order it was shown in. */
export function toPracticeAnswer({
  step,
  ...sent
}: Omit<MistakePracticeAnswer, "itemId" | "mistakeId" | "showing" | "stepId"> & {
  step: PracticeStep;
}): MistakePracticeAnswer {
  const { entry, lesson, question } = step;
  const mistakeId = entry.mistakeId;

  if (lesson) {
    return { ...sent, mistakeId, stepId: lesson.step.id };
  }

  return { ...sent, itemId: question?.itemId ?? "", mistakeId, showing: entry.showing };
}

type Graded = NonNullable<MistakePracticeFeedback>;
type PracticeVerdict = PracticeBatch["progress"][number]["verdict"];
export type SentPracticeAnswer = {
  answer: PracticeAnswer;
  durationMs: number;
  sender: AnswerSender;
};

type PracticePhase =
  | { kind: "idea" }
  | { kind: "answering"; selected: PracticeAnswer | null }
  | ({ kind: "checking" } & SentPracticeAnswer)
  | ({ kind: "answerFailed" } & SentPracticeAnswer)
  | ({
      dispute: SpokenDispute | null;
      feedback: Graded;
      kind: "feedback";
      spoken?: SpokenAnswerGrade;
    } & SentPracticeAnswer)
  | { kind: "ending" }
  | { kind: "finishFailed" }
  | { kind: "ended"; summary: MistakePracticeSummary | null };

/**
 * Keeps the questions it started with: an answer refreshes the page, and a fixed mistake leaves the
 * server's practice, not the run.
 */
type PracticeState = {
  answerIds: string[];
  /** Answers the learner said they said right: sent with the run, counted neither way. */
  disputedIds: string[];
  failures: number;
  /** Mistakes this run took out of the notebook. */
  fixed: number;
  index: number;
  phase: PracticePhase;
  roundId: string;
  /** The server sends only a verdict for steps already played. */
  steps: (PracticeStep | null)[];
  verdicts: PracticeVerdict[];
};

export type PracticeAction =
  | { type: "start" }
  | { answer: PracticeAnswer | null; type: "select" }
  | ({ type: "check" } & SentPracticeAnswer)
  | { audio?: Blob; feedback: Graded; spoken?: SpokenAnswerGrade; type: "answered" }
  | { dispute: SpokenDispute | null; index: number; takeId: string; type: "disputeChanged" }
  | { type: "answerFailed" }
  | { type: "retry" }
  | { type: "next" }
  | { type: "end" }
  | { summary: MistakePracticeSummary | null; type: "ended" }
  | { type: "finishFailed" }
  | ({ type: "loaded" } & PracticeBatch);

function toPracticeSteps(practice: readonly PracticeEntry[]): PracticeStep[] {
  return practice.flatMap<PracticeStep>((entry) => {
    if (entry.lesson) {
      return [{ entry, firstOfEntry: true, lesson: entry.lesson, question: null }];
    }

    return entry.questions.map((question, index) => ({
      entry,
      firstOfEntry: index === 0,
      lesson: null,
      question,
    }));
  });
}

function getOpeningPhase(step: PracticeStep | null | undefined): PracticePhase {
  if (!step) {
    return { kind: "ending" };
  }

  const { submitted, draft } = step.entry;

  if (submitted) {
    return {
      answer: { answer: submitted.answer, kind: "activity" },
      dispute: null,
      durationMs: 0,
      feedback: submitted.feedback,
      kind: "feedback",
      sender: "check",
    };
  }

  if (draft) {
    return {
      kind: "answering",
      selected: draft.answer ? { answer: draft.answer, kind: "activity" } : null,
    };
  }

  return step.firstOfEntry && step.entry.ideasFirst && isIdeaFirst(step.entry.drill)
    ? { kind: "idea" }
    : { kind: "answering", selected: null };
}

/** An empty run still ends through its finish, so a day's block with nothing left completes. */
export function createPracticeState({ practice, progress, roundId }: PracticeBatch): PracticeState {
  const steps = toPracticeSteps(practice);
  const index = steps[0]?.entry.submitted ? progress.length - 1 : progress.length;
  const answerIds = progress.flatMap(({ answerId }) => answerId ?? []);

  return {
    answerIds,
    disputedIds: progress.flatMap(({ answerId, disputed }) =>
      disputed && answerId ? [answerId] : [],
    ),
    failures: 0,
    fixed: progress.reduce((count, step) => count + step.fixed, 0),
    index,
    phase: getOpeningPhase(steps[0]),
    roundId,
    steps: [...progress.slice(0, index).map(() => null), ...steps],
    verdicts: progress.map(({ disputed, verdict }) => (disputed ? "read" : verdict)),
  };
}

/** An explicit unknown is neutral. */
function getPracticeVerdict({
  answer,
  isCorrect,
}: {
  answer: PracticeAnswer;
  isCorrect: boolean;
}): PracticeVerdict {
  if ("dontKnow" in answer) {
    return "read";
  }

  return isCorrect ? "right" : "wrong";
}

function answered(state: PracticeState, action: Extract<PracticeAction, { type: "answered" }>) {
  const { phase } = state;

  if (phase.kind !== "checking") {
    return state;
  }

  const checked: PracticeState = {
    ...state,
    failures: 0,
    phase: {
      ...phase,
      answer: action.spoken
        ? { kind: "spokenAnswer" as const, text: action.spoken.transcript }
        : phase.answer,
      dispute: openSpokenDispute({
        audio: action.audio ?? null,
        disputeId: action.spoken?.disputeId,
      }),
      feedback: action.feedback,
      kind: "feedback" as const,
      spoken: action.spoken,
    },
  };

  return state.index < state.verdicts.length
    ? checked
    : {
        ...checked,
        answerIds: action.feedback.answerId
          ? [...state.answerIds, action.feedback.answerId]
          : state.answerIds,
        fixed: state.fixed + action.feedback.fixedMistakeIds.length,
        verdicts: [
          ...state.verdicts,
          action.feedback.lessonResult?.checked === false
            ? "read"
            : getPracticeVerdict({ ...phase, isCorrect: action.feedback.isCorrect }),
        ],
      };
}

/**
 * The server's answer to "I said it right" on the take at `index`, which may come once the run has
 * moved on: a disputed take counts neither way, so its mark on the run is neutral.
 */
function changeDispute(
  state: PracticeState,
  { dispute, index, takeId }: Extract<PracticeAction, { type: "disputeChanged" }>,
): PracticeState {
  const { phase } = state;

  const next =
    phase.kind === "feedback" && state.index === index && phase.dispute?.takeId === takeId
      ? { ...state, phase: { ...phase, dispute } }
      : state;

  if (!isDisputed(dispute) || state.disputedIds.includes(takeId)) {
    return next;
  }

  return {
    ...next,
    disputedIds: [...state.disputedIds, takeId],
    verdicts: state.verdicts.map((verdict, position) => (position === index ? "read" : verdict)),
  };
}

export function practiceReducer(state: PracticeState, action: PracticeAction): PracticeState {
  switch (action.type) {
    case "start":
      return { ...state, phase: { kind: "answering", selected: null } };
    case "select":
      return state.phase.kind === "answerFailed" &&
        isUnchangedAnswer(action.answer, state.phase.answer)
        ? state
        : { ...state, phase: { kind: "answering", selected: action.answer } };
    case "check":
      return {
        ...state,
        phase: {
          answer: action.answer,
          durationMs: action.durationMs,
          kind: "checking",
          sender: action.sender,
        },
      };
    case "answered":
      return answered(state, action);
    case "disputeChanged":
      return changeDispute(state, action);
    case "answerFailed":
      return state.phase.kind === "checking"
        ? {
            ...state,
            failures: state.failures + 1,
            phase: { ...state.phase, kind: "answerFailed" },
          }
        : state;
    case "retry":
      return state.phase.kind === "answerFailed"
        ? { ...state, phase: { ...state.phase, kind: "checking" } }
        : state;
    case "next":
      return {
        ...state,
        index: state.index + 1,
        phase: getOpeningPhase(state.steps[state.index + 1]),
      };
    case "end":
      return { ...state, phase: { kind: "ending" } };
    case "ended":
      return { ...state, phase: { kind: "ended", summary: action.summary } };
    case "finishFailed":
      return state.phase.kind === "ending"
        ? { ...state, failures: state.failures + 1, phase: { kind: "finishFailed" } }
        : state;
    case "loaded":
      return createPracticeState(action);
    default:
      return state;
  }
}

/**
 * Practicing again can fix something today only while an entry missed on an earlier day is still
 * open in the run's scope, which the finish says (`hasMorePractice`).
 */
export function canPracticeAgain(state: PracticeState): boolean {
  return state.phase.kind === "ended" && Boolean(state.phase.summary?.hasMorePractice);
}

/** The run's own score, from its answers: a batch whose answers earn nothing new still has one. */
export function getPracticeScore(state: PracticeState) {
  return {
    answered: state.answerIds.filter((id) => !state.disputedIds.includes(id)).length,
    correct: state.verdicts.filter((verdict) => verdict === "right").length,
    fixed: state.fixed,
  };
}

export function getPracticeSegments(state: PracticeState): TaskSegment[] {
  return state.steps.map((_, index) => {
    const verdict = state.verdicts[index];

    if (verdict !== undefined) {
      return verdict === "read" ? "done" : verdict;
    }

    return index === state.index ? "current" : "ahead";
  });
}

export function getPracticeAnswer(state: PracticeState): PracticeAnswer | null {
  if (state.phase.kind === "answering") {
    return state.phase.selected;
  }

  return "answer" in state.phase ? state.phase.answer : null;
}
