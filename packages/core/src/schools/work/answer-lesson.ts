import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type WorkAnswer } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { isFixedSince } from "../../content-fixes/fixed-since";
import { checkSaved, toCheckResult } from "../../lesson-player/_utils/check-results";
import { pickClosingAnswer } from "../../lesson-player/_utils/closing-answer";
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
import { assignScene } from "../../lesson-player/_utils/shown-step-options";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import {
  type LessonStepAnswer,
  type LessonStepCheckInput,
  type LessonStepCheckResult,
} from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { toAskedQuestion } from "./asked-question";
import { type HeldWork, getWorkSeed, holdLessonWork } from "./hold-work";
import { isScored, readLessonAnswer, splitWords, toWaitingResult } from "./lesson-answers";
import { playsInSchool } from "./plays-in-school";
import { recordAnswers } from "./record-answers";
import { toJson } from "./to-json";
import { readWorkPlace, toSavedPlace } from "./work-place";

type RecorderDb = Parameters<typeof recordAnswers>[0]["db"] & Parameters<typeof holdLessonWork>[0];

export type LessonAnswerInput = Pick<
  LessonStepCheckInput,
  "answer" | "durationMs" | "retryRound" | "usedHelp"
> & { attemptId: string };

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
    loadStepToCheck({ row, saved: null }),
    findFixedScreens({ screens: [row], startedAt: row.generatedAt }),
  ]);

  return { fixedAt: fixed.get(row.id) ?? null, loaded, row };
}

type LoadedScreen = NonNullable<Awaited<ReturnType<typeof loadScreen>>>;

type AnsweredScreen = {
  answer: LessonStepAnswer;
  /** To this screen, oldest first. */
  earlier: WorkAnswer[];
  held: HeldWork;
  input: LessonAnswerInput;
  receivedAt: Date;
  screen: LoadedScreen;
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict;
};

/** The same submission again: what it said the first time stands. */
function replay({ answer, earlier, input, step, verdict }: AnsweredScreen): LessonAnswerOutcome {
  const saved = earlier.find((row) => row.submissionId === input.attemptId);

  if (!saved) {
    return { status: "invalid" };
  }

  const { answer: savedAnswer, score } = readLessonAnswer(saved);

  if (needsPrivateCheck(step) && !isDeepStrictEqual(toJson(savedAnswer ?? {}), toJson(answer))) {
    return { status: "invalid" };
  }

  if (saved.verdict === "waiting") {
    return { result: toWaitingResult({ answerText: verdict.answerText, step }), status: "checked" };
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

  const newest = earlier.toReversed();

  return (
    earlier.some((row) => !isScored(row) || row.answeredAt > receivedAt) ||
    pickClosingAnswer({
      answers: newest.map((row) => ({ id: row.id, isCorrect: row.verdict === "right" })),
      isCorrect: verdict.checked ? verdict.isCorrect : undefined,
    }) !== null
  );
}

function decideVerdict({ input, step, verdict }: AnsweredScreen): WorkAnswer["verdict"] {
  if (input.retryRound !== undefined || (!verdict.checked && step.kind === "activity")) {
    return "practice";
  }

  if (!verdict.checked) {
    return "waiting";
  }

  return verdict.isCorrect ? "right" : "wrong";
}

async function record(
  { answer, earlier, held, input, receivedAt, screen, step, verdict }: AnsweredScreen,
  { db, timeZone, verdict: decided }: Given & { verdict: WorkAnswer["verdict"] },
) {
  const { row } = screen;
  const { given, words } = splitWords({ answer, step });

  const question = toAskedQuestion(step) ?? {
    correctAnswer: null,
    format: step.kind,
    id: step.id,
    options: [],
    question: "",
  };

  const [recorded] = await recordAnswers({
    answers: [
      {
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
        points: null,
        question,
        round: Math.max(0, ...earlier.map((other) => other.round)) + 1,
        skillId: getAnswerSkillId({
          lessonSkillIds: row.lesson.skills.map((skill) => skill.skillId),
          stepSkillId: row.skillId,
        }),
        submissionId: input.attemptId,
        verdict: decided,
        via: "screen",
        words,
        work: { assignmentId: held.assignment.id, id: held.work.id, personId: held.work.personId },
      },
    ],
    db,
    timeZone,
  });

  return recorded?.status === "recorded";
}

/** A practice's unsent work goes once it's sent, and the screen opens on what came of it. */
async function leaveExercise({ held: { work }, step }: AnsweredScreen, { db }: Given) {
  const sitting = readWorkPlace(work);
  const { place } = sitting;

  if (place?.stepId !== step.id || place.view !== "exercise") {
    return;
  }

  const { draft: _draft, ...rest } = place;

  await db.work.update({
    data: { place: toJson(toSavedPlace({ ...sitting, place: { ...rest, view: "debrief" } })) },
    where: { id: work.id },
  });
}

type Given = { db: RecorderDb; timeZone: string };

type Submission = {
  input: LessonAnswerInput;
  /** Taken before anything could reorder two answers sent together. */
  receivedAt: Date;
  screen: LoadedScreen;
};

/** The screen as this try shows it. Null for one that isn't there to answer, or not a second time. */
function findStep({
  held: { work },
  input,
  saved,
  screen: { loaded, row },
}: Submission & { held: HeldWork; saved: WorkAnswer | undefined }): PlayableLibraryStep | null {
  if ("outcome" in loaded) {
    return null;
  }

  const { enrollmentId, try: round } = work;
  const seed = getWorkSeed({ enrollmentId, lessonId: row.lessonId, round });

  const step = assignScene({
    language: row.lesson.language,
    seed: `${seed}:${row.id}`,
    step: loaded.step,
  });

  const mayAnswer =
    input.retryRound === undefined ||
    (!saved && step.kind === "activity" && step.content.practice !== undefined);

  return mayAnswer && playsInSchool(step) ? step : null;
}

function isCorrectedSince({ held, input, screen: { fixedAt } }: Submission & { held: HeldWork }) {
  return (
    input.retryRound === undefined &&
    fixedAt !== null &&
    isFixedSince({ fixedAt, startedAt: readWorkPlace(held.work).openedAt })
  );
}

async function save(answered: AnsweredScreen, given: Given): Promise<LessonAnswerOutcome> {
  const { step, verdict } = answered;
  const decided = decideVerdict(answered);
  const isKept = !isClosed(answered) && (await record(answered, { ...given, verdict: decided }));

  if (!isKept && needsPrivateCheck(step)) {
    return { status: "invalid" };
  }

  if (isKept && step.kind === "activity" && step.content.practice) {
    await leaveExercise(answered, given);
  }

  return {
    result:
      decided === "waiting"
        ? toWaitingResult({ answerText: verdict.answerText, step })
        : toCheckResult({ savedMistake: false, verdict }),
    status: "checked",
  };
}

/**
 * A student's answer to a screen of a lesson they were given. Zoonk's own graders judge it by code alone.
 * What code can't judge waits for the teacher, and a screen corrected while they looked at it costs nothing.
 */
export async function answerLesson({
  db,
  input,
  receivedAt,
  screen,
  timeZone,
  workId,
}: Given & Submission & { workId: string }): Promise<LessonAnswerOutcome> {
  const held = await holdLessonWork(db, workId);
  const { loaded, row } = screen;

  if (held?.assignment.lessonId !== row.lessonId || held.assignment.version !== row.version) {
    return { status: "notFound" };
  }

  const saved = held.answers.find((answer) => answer.submissionId === input.attemptId);

  if (!saved && held.work.state !== "started") {
    return { status: "runEnded" };
  }

  if ("outcome" in loaded && loaded.outcome.status === "checked") {
    return loaded.outcome;
  }

  const step = findStep({ held, input, receivedAt, saved, screen });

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
  return saved ? replay(answered) : save(answered, { db, timeZone });
}
