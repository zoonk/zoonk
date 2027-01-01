import "server-only";
import { isDeepStrictEqual } from "node:util";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { isFixedSince } from "../../content-fixes/fixed-since";
import { checkSaved, toCheckResult } from "../../lesson-player/_utils/check-results";
import { findSettlingAnswer } from "../../lesson-player/_utils/closing-answer";
import {
  findFixedScreens,
  loadStepToCheck,
  toExcused,
} from "../../lesson-player/_utils/fixed-screens";
import {
  type LessonAnswerVerdict,
  gradeLessonAnswer,
} from "../../lesson-player/_utils/grade-lesson-answer";
import { getAnsweredKind } from "../../lesson-player/_utils/lesson-mistake-snapshot";
import { findGivenStepRow, getAnswerSkillId } from "../../lesson-player/_utils/lesson-rows";
import { needsPrivateCheck } from "../../lesson-player/_utils/private-check";
import { EXPECTED_ANSWER_MS } from "../../lesson-player/_utils/record-lesson-check";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import {
  type LessonStepAnswer,
  type LessonStepCheckInput,
  type LessonStepCheckResult,
  lessonStepCheckInputSchema,
  lessonStepCheckResultSchema,
} from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { listAskedQuestions } from "./asked-question";
import {
  type LessonAnswerRow,
  type ReadsNext,
  isScored,
  readLessonAnswer,
  splitWords,
  toWaitingResult,
} from "./lesson-answers";
import { playsInSchool } from "./plays-in-school";
import { type AnswerToRecord } from "./record-answers";
import { readSavedAnswer } from "./saved-answer";
import { keepSituations, splitSituations } from "./situation-answers";
import { toJson } from "./to-json";
import { type WorkPlace } from "./work-place";

/** An answer as it's kept, whose it is aside. */
export type AnswerToKeep = Omit<
  AnswerToRecord,
  "markedById" | "points" | "round" | "via" | "work"
> & { round: number };

/** One try at a lesson, held until the transaction ends: a student's work, or a teacher's own training. */
export type LessonTry = {
  /** Oldest first. */
  answers: readonly LessonAnswerRow[];
  isOpen: boolean;
  /** False when it isn't the one that stands. */
  keepAnswer: (answer: AnswerToKeep) => Promise<boolean>;
  keepSitting: (sitting: WorkPlace) => Promise<void>;
  lesson: { id: string; version: number };
  readsNext: ReadsNext;
  sitting: WorkPlace;
};

type LessonAnswerInput = Pick<
  LessonStepCheckInput,
  "answer" | "durationMs" | "retryRound" | "usedHelp"
> & { attemptId: string };

/** What a device sends with an answer. Which try it's in is each caller's to add. */
export const lessonAnswerInput = lessonStepCheckInputSchema
  .pick({ answer: true, durationMs: true, retryRound: true, usedHelp: true })
  .extend({ attemptId: uuidSchema(), stepId: uuidSchema() });

export const lessonAnswerOutput = z.object({
  outcome: z.union([
    z.object({ result: lessonStepCheckResultSchema, status: z.literal("checked") }),
    z.object({ status: z.enum(["invalid", "notFound", "runEnded"]) }),
  ]),
});

export type LessonAnswerOutcome =
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "invalid" | "notFound" | "runEnded" };

/**
 * One screen as it's graded, read with the ordinary connection before the school's transaction opens.
 * Whoever answers it names only its id, so `answerLesson` checks that it belongs to their work.
 */
export async function loadScreen(stepId: string) {
  const row = isUuid(stepId) ? await findGivenStepRow(stepId) : null;

  if (!row) {
    return null;
  }

  const [loaded, fixed] = await Promise.all([
    loadStepToCheck({ covered: false, row, saved: null, userId: null }),
    findFixedScreens({ screens: [row], startedAt: row.generatedAt }),
  ]);

  return { fixedAt: fixed.get(row.id) ?? null, loaded, row };
}

export async function loadAnsweredScreen({ stepId }: { stepId: string }) {
  // Taken before the screen is read, which can reorder two answers sent together.
  const receivedAt = new Date();
  return { receivedAt, screen: await loadScreen(stepId) };
}

type LoadedScreen = NonNullable<Awaited<ReturnType<typeof loadScreen>>>;

type AnsweredScreen = {
  answer: LessonStepAnswer;
  /** To this screen, oldest first. */
  earlier: LessonAnswerRow[];
  held: LessonTry;
  input: LessonAnswerInput;
  receivedAt: Date;
  screen: LoadedScreen;
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict;
};

/** The same submission again: what it said the first time stands. */
function replay({
  answer,
  earlier,
  held: { readsNext },
  input,
  step,
  verdict,
}: AnsweredScreen): LessonAnswerOutcome {
  const saved = earlier.find((row) => row.submissionId === input.attemptId);

  if (!saved) {
    return { status: "invalid" };
  }

  const { answer: savedAnswer, score } = readLessonAnswer(saved);

  if (needsPrivateCheck(step) && !isDeepStrictEqual(toJson(savedAnswer ?? {}), toJson(answer))) {
    return { status: "invalid" };
  }

  if (saved.verdict === "waiting") {
    const { answerText } = verdict;
    return { result: toWaitingResult({ answerText, readsNext, step }), status: "checked" };
  }

  return {
    result: isScored(saved)
      ? checkSaved({
          fromCode: true,
          hasQuestion: false,
          saved: { isCorrect: saved.verdict === "right", score },
          verdict,
        })
      : toCheckResult({ savedMistake: false, verdict }),
    status: "checked",
  };
}

function isClosed({ earlier, input, receivedAt, verdict }: AnsweredScreen): boolean {
  if (input.retryRound !== undefined) {
    return earlier.length === 0 || earlier.some((row) => row.answeredAt > receivedAt);
  }

  return (
    earlier.some((row) => !isScored(row) || row.answeredAt > receivedAt) ||
    findSettlingAnswer(
      earlier.map((row) => ({
        answer: readSavedAnswer(row.answer).given,
        id: row.id,
        isCorrect: row.verdict === "right",
      })),
      verdict.checked ? verdict.isCorrect : undefined,
    ) !== null
  );
}

function decideVerdict({
  input,
  step,
  verdict,
  screen,
}: AnsweredScreen): LessonAnswerRow["verdict"] {
  if (input.retryRound !== undefined || (!verdict.checked && step.kind === "activity")) {
    return "practice";
  }

  if (!verdict.checked) {
    return screen.row.lesson.targetLanguage ? "practice" : "waiting";
  }

  return verdict.isCorrect ? "right" : "wrong";
}

function keep(
  { answer, earlier, held, input, receivedAt, screen, step, verdict }: AnsweredScreen,
  decided: LessonAnswerRow["verdict"],
): Promise<boolean> {
  const { row } = screen;
  const { given, words } = splitWords({ answer, step });
  const [asked] = listAskedQuestions(step);

  const kept = {
    answer: {
      durationMs: input.durationMs,
      expectedDurationMs: EXPECTED_ANSWER_MS[getAnsweredKind({ answer, kind: row.kind })],
      given,
      picked: words ? null : verdict.answerText,
      score: verdict.score,
      teaches: true,
      usedHelp: input.usedHelp ?? false,
    },
    answeredAt: receivedAt,
    itemId: row.itemId,
    question: asked ?? {
      correctAnswer: null,
      format: step.kind,
      id: step.id,
      options: [],
      question: "",
    },
    round: Math.max(0, ...earlier.map((other) => other.round)) + 1,
    skillId: getAnswerSkillId(row),
    submissionId: input.attemptId,
    verdict: decided,
    words,
  };

  const answers = splitSituations({ answer, step, submissionId: input.attemptId });
  return answers ? keepSituations({ answers, held, kept, step }) : held.keepAnswer(kept);
}

/** A practice's unsent work goes once it's sent, and the screen opens on what came of it. */
async function leaveExercise({ held: { keepSitting, sitting }, step }: AnsweredScreen) {
  const { place } = sitting;

  if (place?.stepId !== step.id || place.view !== "exercise") {
    return;
  }

  const { draft: _draft, ...rest } = place;

  await keepSitting({ ...sitting, place: { ...rest, view: "debrief" } });
}

export type AnswerSubmission = {
  input: LessonAnswerInput;
  /** Taken before anything could reorder two answers sent together. */
  receivedAt: Date;
  screen: LoadedScreen;
};

/** The screen as this try shows it. Null for one that isn't there to answer, or not a second time. */
function findStep({
  input,
  saved,
  screen: { loaded },
}: Pick<AnswerSubmission, "input" | "screen"> & {
  saved: LessonAnswerRow | undefined;
}): PlayableLibraryStep | null {
  if ("outcome" in loaded) {
    return null;
  }

  const { step } = loaded;

  const mayAnswer =
    input.retryRound === undefined ||
    (!saved && step.kind === "activity" && step.content.practice !== undefined);

  return mayAnswer && playsInSchool(step) ? step : null;
}

function isCorrectedSince({
  held,
  input,
  screen: { fixedAt },
}: AnswerSubmission & { held: LessonTry }) {
  return (
    input.retryRound === undefined &&
    fixedAt !== null &&
    isFixedSince({ fixedAt, startedAt: held.sitting.openedAt })
  );
}

async function save(answered: AnsweredScreen): Promise<LessonAnswerOutcome> {
  const { held, step, verdict } = answered;
  const decided = decideVerdict(answered);
  const isKept = !isClosed(answered) && (await keep(answered, decided));

  if (!isKept && needsPrivateCheck(step)) {
    return { status: "invalid" };
  }

  if (isKept && step.kind === "activity" && step.content.practice) {
    await leaveExercise(answered);
  }

  return {
    result:
      decided === "waiting"
        ? toWaitingResult({ answerText: verdict.answerText, readsNext: held.readsNext, step })
        : toCheckResult({ savedMistake: false, verdict }),
    status: "checked",
  };
}

/**
 * An answer to a screen of a lesson at school. Zoonk's own graders judge it by code alone, and a screen
 * corrected while they looked at it costs nothing.
 */
export async function answerLessonTry({
  held,
  input,
  receivedAt,
  screen,
}: AnswerSubmission & { held: LessonTry | null }): Promise<LessonAnswerOutcome> {
  const { loaded, row } = screen;

  if (held?.lesson.id !== row.lessonId || held.lesson.version !== row.version) {
    return { status: "notFound" };
  }

  const saved = held.answers.find((answer) => answer.submissionId === input.attemptId);

  if (!saved && !held.isOpen) {
    return { status: "runEnded" };
  }

  if ("outcome" in loaded && loaded.outcome.status === "checked") {
    return loaded.outcome;
  }

  const step = findStep({ input, saved, screen });

  if (!step) {
    return { status: "invalid" };
  }

  const answer = toStoredAnswer({
    answer: input.answer,
    language: row.lesson.targetLanguage,
    step,
  });

  const verdict = await gradeLessonAnswer({
    answer,
    lesson: row.lesson,
    listDecides: true,
    savedIsCorrect: saved && isScored(saved) ? saved.verdict === "right" : undefined,
    step,
    useModel: false,
  });

  if (!saved && !verdict?.isCorrect && isCorrectedSince({ held, input, receivedAt, screen })) {
    const excused = toCheckResult({ savedMistake: false, verdict: toExcused(verdict) });
    return { result: excused, status: "checked" };
  }

  if (!verdict) {
    return { status: "invalid" };
  }

  const earlier = held.answers.filter((other) => other.questionKey === row.id);
  const answered = { answer, earlier, held, input, receivedAt, screen, step, verdict };
  return saved ? replay(answered) : save(answered);
}
