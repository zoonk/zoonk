import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TeamsOwnAnswer } from "@zoonk/db";
import { isFixedSince } from "../../../content-fixes/fixed-since";
import { checkSaved, toCheckResult } from "../../../lesson-player/_utils/check-results";
import { pickClosingAnswer } from "../../../lesson-player/_utils/closing-answer";
import { toExcused } from "../../../lesson-player/_utils/fixed-screens";
import {
  type LessonAnswerVerdict,
  gradeLessonAnswer,
} from "../../../lesson-player/_utils/grade-lesson-answer";
import { needsPrivateCheck } from "../../../lesson-player/_utils/private-check";
import { assignScene } from "../../../lesson-player/_utils/shown-step-options";
import { toStoredAnswer } from "../../../lesson-player/_utils/stored-answer";
import { type LessonStepAnswer, type LessonStepCheckResult } from "../../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../../lesson-player/playable-lesson";
import { type LoadedScreen, playsHere } from "./given-content";
import { type OwnVerdict, isMarked, readSavedAnswer, toUnmarkedResult } from "./own-answers";
import { toJson } from "./to-json";

export type SentAnswer = { answer: LessonStepAnswer; attemptId: string; retryRound?: number };

export type AnswerOutcome =
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "invalid" | "notFound" | "runEnded" };

/** What to keep of an answer, or null when it changes nothing. */
export type AnswerToKeep = { answer: LessonStepAnswer; score: number | null; verdict: OwnVerdict };

export type AnsweredScreen = { keep: AnswerToKeep | null; outcome: AnswerOutcome };

type Asked = {
  /** Every answer of this go at the lesson, oldest first. */
  answers: readonly TeamsOwnAnswer[];
  /** A finished lesson opened again answers and keeps nothing. */
  isDone: boolean;
  receivedAt: Date;
  screen: LoadedScreen;
  /** The order this go at the lesson shows its choices in. */
  seed: string;
  sent: SentAnswer;
  startedAt: Date;
};

function findStep({
  screen: { loaded, row },
  seed,
  sent: { retryRound },
}: Asked): PlayableLibraryStep | null {
  if ("outcome" in loaded) {
    return null;
  }

  const step = assignScene({
    language: row.lesson.language,
    seed: `${seed}:${row.id}`,
    step: loaded.step,
  });

  const mayAnswer =
    retryRound === undefined || (step.kind === "activity" && step.content.practice !== undefined);

  return mayAnswer && playsHere(step) ? step : null;
}

type Graded = {
  answer: LessonStepAnswer;
  asked: Asked;
  /** To this screen. */
  earlier: readonly TeamsOwnAnswer[];
  step: PlayableLibraryStep;
  verdict: LessonAnswerVerdict;
};

/** The same submission again: what it said the first time stands. */
function repeat({ answer, step, verdict }: Graded, saved: TeamsOwnAnswer): AnswerOutcome {
  const kept = readSavedAnswer(saved);

  if (
    needsPrivateCheck(step) &&
    !isDeepStrictEqual(toJson({ answer: kept.answer }), toJson({ answer }))
  ) {
    return { status: "invalid" };
  }

  if (kept.verdict === "unmarked") {
    return {
      result: toUnmarkedResult({ answerText: verdict.answerText, step }),
      status: "checked",
    };
  }

  return {
    result: isMarked(kept)
      ? checkSaved({
          fromCode: step.kind !== "typedAnswer" || verdict.checked,
          hasQuestion: false,
          saved: { isCorrect: kept.verdict === "right", score: kept.score },
          verdict,
        })
      : toCheckResult({ savedMistake: false, verdict }),
    status: "checked",
  };
}

function decide({ asked, step, verdict }: Graded): OwnVerdict {
  if (asked.sent.retryRound !== undefined || (!verdict.checked && step.kind === "activity")) {
    return "practice";
  }

  if (!verdict.checked) {
    return "unmarked";
  }

  return verdict.isCorrect ? "right" : "wrong";
}

/** A screen answered right, or missed three times, keeps nothing more. */
function isClosed({ asked: { receivedAt, sent }, earlier, verdict }: Graded): boolean {
  const isOvertaken = earlier.some(({ createdAt }) => createdAt > receivedAt);

  if (sent.retryRound !== undefined) {
    return earlier.length === 0 || isOvertaken;
  }

  const kept = earlier.map((row) => ({ id: row.id, ...readSavedAnswer(row) })).toReversed();

  return (
    isOvertaken ||
    kept.some((answer) => !isMarked(answer)) ||
    pickClosingAnswer({
      answers: kept.map(({ id, verdict: said }) => ({ id, isCorrect: said === "right" })),
      isCorrect: verdict.checked ? verdict.isCorrect : undefined,
    }) !== null
  );
}

function settle(graded: Graded): AnsweredScreen {
  const { answer, asked, step, verdict } = graded;
  const decided = decide(graded);
  const isKept = !asked.isDone && !isClosed(graded);

  if (!isKept && !asked.isDone && needsPrivateCheck(step)) {
    return { keep: null, outcome: { status: "invalid" } };
  }

  return {
    keep: isKept ? { answer, score: verdict.score, verdict: decided } : null,
    outcome: {
      result:
        decided === "unmarked"
          ? toUnmarkedResult({ answerText: verdict.answerText, step })
          : toCheckResult({ savedMistake: false, verdict }),
      status: "checked",
    },
  };
}

/** Marked by code alone, with Zoonk's own graders. A screen corrected while they looked at it costs nothing. */
export async function answerScreen(asked: Asked): Promise<AnsweredScreen> {
  const { answers, screen, sent, startedAt } = asked;
  const { fixedAt, loaded, row } = screen;

  if ("outcome" in loaded && loaded.outcome.status === "checked") {
    return { keep: null, outcome: loaded.outcome };
  }

  const step = findStep(asked);

  if (!step) {
    return { keep: null, outcome: { status: "invalid" } };
  }

  const saved = answers.find(({ id }) => id === sent.attemptId);
  const kept = saved && readSavedAnswer(saved);
  const language = row.lesson.targetLanguage;
  const answer = toStoredAnswer({ answer: sent.answer, language, step });

  const verdict = await gradeLessonAnswer({
    answer,
    lesson: row.lesson,
    savedIsCorrect: kept && isMarked(kept) ? kept.verdict === "right" : undefined,
    step,
    useModel: false,
  });

  const isExcused =
    !saved &&
    !verdict?.isCorrect &&
    sent.retryRound === undefined &&
    fixedAt !== null &&
    isFixedSince({ fixedAt, startedAt });

  if (isExcused) {
    const result = toCheckResult({ savedMistake: false, verdict: toExcused(verdict) });
    return { keep: null, outcome: { result, status: "checked" } };
  }

  if (!verdict) {
    return { keep: null, outcome: { status: "invalid" } };
  }

  const earlier = answers.filter(({ stepId }) => stepId === row.id);
  const graded = { answer, asked, earlier, step, verdict };
  return saved ? { keep: null, outcome: repeat(graded, saved) } : settle(graded);
}
