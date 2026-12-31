import { isDeepStrictEqual } from "node:util";
import { type StepKind, type TransactionClient } from "@zoonk/db";
import "server-only";
import {
  loadLanguageStepEvidence,
  writeLanguageStepEvidence,
} from "../../language/levels/record-language-evidence";
import { toLineRecall } from "../../language/words/line-recall";
import { recordAnswerOnce } from "../../learner/_utils/answer-once";
import { recordLessonWindowAnswer } from "../../sessions/_utils/record-lesson-window";
import { type LessonStepCheckOutcome } from "../check-lesson-step";
import { type LessonStepCheckInput } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { findClosingAnswer, finishPractice, savePracticeAnswer } from "./answer-recording";
import { checkSaved, toCheckResult } from "./check-results";
import { type LessonAnswerVerdict } from "./grade-lesson-answer";
import { getAnsweredKind, lessonMistakeSnapshot } from "./lesson-mistake-snapshot";
import { type findPlayableStepRow } from "./lesson-rows";
import {
  type findLessonRun,
  getRunStudySessionId,
  hasAnswerSince,
  lockOpenRun,
} from "./lesson-runs";
import { needsPrivateCheck } from "./private-check";

export const EXPECTED_ANSWER_MS: Partial<Record<StepKind, number>> = {
  activity: 45_000,
  spokenAnswer: 30_000,
  typedAnswer: 60_000,
};

type PlayableStepRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

export async function recordCheck({
  attemptId,
  input,
  receivedAt,
  row,
  run,
  organizationId,
  skillId,
  step,
  timeZone,
  userId,
  verdict,
}: {
  attemptId: string;
  organizationId?: string;
  input: LessonStepCheckInput;
  receivedAt: Date;
  row: PlayableStepRow;
  run: NonNullable<Awaited<ReturnType<typeof findLessonRun>>>;
  skillId: string | null;
  step: PlayableLibraryStep;
  timeZone: string;
  userId: string;
  verdict: LessonAnswerVerdict;
}): Promise<LessonStepCheckOutcome> {
  const answeredKind = getAnsweredKind({ answer: input.answer, kind: row.kind });
  const snapshot = lessonMistakeSnapshot({ answeredKind, lesson: row.lesson, step, verdict });

  const evidence = await loadLanguageStepEvidence({
    isCorrect: verdict.isCorrect,
    lesson: row.lesson,
    step: { kind: answeredKind },
    userId,
  });

  const outcome = await recordAnswerOnce({
    answer: {
      answer: input.answer,
      // Preserve arrival order even when grades finish out of order.
      answeredAt: receivedAt,
      attemptId,
      graded: {
        durationMs: input.durationMs,
        expectedDurationMs: EXPECTED_ANSWER_MS[answeredKind],
        isCorrect: verdict.isCorrect,
        score: verdict.score,
        usedHint: input.usedHelp ?? false,
      },
      itemId: row.itemId,
      language: row.lesson.language,
      lessonRun: { lessonId: row.lessonId, startedAt: run.startedAt },
      mistake: snapshot ? { questionText: snapshot.question, snapshot } : null,
      purpose: "learning",
      recall: toLineRecall({
        answer: input.answer,
        isCorrect: verdict.isCorrect,
        language: row.lesson.targetLanguage,
        looked: input.usedHelp,
        spelling: verdict.spelling,
        step,
      }),
      skillId,
      stepId: row.id,
      studySessionId: getRunStudySessionId(run),
      targetLanguage: row.lesson.targetLanguage,
      timeZone,
      userId,
    },
    refuse: async (transaction: TransactionClient) => {
      if (!(await lockOpenRun(transaction, run.id))) {
        return "runEnded";
      }

      const closingAnswer = await findClosingAnswer({
        attemptId,
        client: transaction,
        isCorrect: verdict.isCorrect,
        lessonId: row.lessonId,
        organizationId,
        stepId: row.id,
        until: run.startedAt,
        userId,
      });

      if (closingAnswer) {
        return closingAnswer;
      }

      const overtaken = await hasAnswerSince(transaction, {
        attemptId,
        since: receivedAt,
        stepId: row.id,
        userId,
      });

      return overtaken ? "overtaken" : null;
    },
    withAnswer: async (transaction, attempt) => {
      if (step.kind === "activity" && step.content.practice) {
        await finishPractice(transaction, {
          lessonId: row.lessonId,
          organizationId,
          run,
          stepId: row.id,
          userId,
        });
      }

      if (evidence) {
        await writeLanguageStepEvidence(transaction, evidence);
      }

      await recordLessonWindowAnswer(transaction, {
        attempt,
        kind: answeredKind,
        lessonId: row.lessonId,
        run,
      });
    },
  });

  if (
    needsPrivateCheck(step) &&
    (outcome.status === "refused" ||
      (outcome.status === "saved" && !isDeepStrictEqual(outcome.saved.answer, input.answer)))
  ) {
    return {
      status:
        outcome.status === "refused" && outcome.refusal === "runEnded" ? "runEnded" : "invalid",
    };
  }

  if (outcome.status === "refused") {
    return outcome.refusal === "runEnded"
      ? { status: "runEnded" }
      : { result: toCheckResult({ savedMistake: false, verdict }), status: "checked" };
  }

  if (outcome.status === "saved") {
    const result = checkSaved({
      fromCode: row.kind !== "typedAnswer",
      hasQuestion: snapshot !== null,
      saved: outcome.saved,
      verdict,
    });

    return { result, status: "checked" };
  }

  return {
    result: toCheckResult({ savedMistake: outcome.recorded.mistake !== null, verdict }),
    status: "checked",
  };
}

export async function recordCompletion({
  answer,
  attemptId,
  organizationId,
  retryRound,
  receivedAt,
  row,
  step,
  run,
  userId,
  verdict,
  withFirstAnswer,
}: Pick<
  Parameters<typeof recordCheck>[0],
  "attemptId" | "organizationId" | "receivedAt" | "row" | "run" | "step" | "userId" | "verdict"
> &
  Pick<LessonStepCheckInput, "answer" | "retryRound"> &
  Pick<
    Parameters<typeof savePracticeAnswer>[0],
    "withFirstAnswer"
  >): Promise<LessonStepCheckOutcome> {
  const status = await savePracticeAnswer({
    lessonId: row.lessonId,
    organizationId,
    reopened: Boolean(run.endedAt),
    retryRound,
    run,
    submission: {
      answer,
      answeredAt: receivedAt.toISOString(),
      id: attemptId,
      stepId: row.id,
      ...(verdict.readings?.kind === "sketch" && {
        sketchDetails: {
          assessment: verdict.readings.assessment,
          thumbnail: verdict.readings.thumbnail,
        },
      }),
      ...(verdict.readings &&
        "feedback" in verdict.readings &&
        verdict.readings.feedback && { writingFeedback: verdict.readings.feedback }),
    },
    userId,
    withFirstAnswer,
  });

  if (status === "closed" && needsPrivateCheck(step)) {
    return { status: "invalid" };
  }

  return status === "runEnded" || status === "invalid"
    ? { status }
    : { result: toCheckResult({ savedMistake: false, verdict }), status: "checked" };
}
