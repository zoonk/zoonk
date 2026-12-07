import "server-only";
import { type StepKind, type TransactionClient } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import {
  loadLanguageStepEvidence,
  writeLanguageStepEvidence,
} from "../language/levels/record-language-evidence";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import {
  findSavedAttempt,
  getAnswerAttemptId,
  recordAnswerOnce,
} from "../learner/_utils/answer-once";
import { getLearnerTimeZone } from "../learner/_utils/goal-time-zone";
import { claimModelGrade } from "../learner/_utils/model-grading";
import { recordLessonWindowAnswer } from "../sessions/_utils/record-lesson-window";
import { countLessonTakesMovedPast } from "../spoken-takes/_utils/count-held-takes";
import { getSession } from "../users/get-session";
import { findClosingAnswer } from "./_utils/answer-recording";
import { checkSaved, toCheckResult } from "./_utils/check-results";
import { excuseFixedAnswer, loadStepToCheck } from "./_utils/fixed-screens";
import { type LessonAnswerVerdict, gradeLessonAnswer } from "./_utils/grade-lesson-answer";
import { getAnsweredKind, lessonMistakeSnapshot } from "./_utils/lesson-mistake-snapshot";
import { findPlayableStepRow, getAnswerSkillId } from "./_utils/lesson-rows";
import {
  findLessonRun,
  getRunStudySessionId,
  hasAnswerSince,
  lockOpenRun,
} from "./_utils/lesson-runs";
import { resolveMeasuredOutput } from "./_utils/resolve-measured-output";
import { getStepQuestion } from "./_utils/step-question";
import { toStoredAnswer } from "./_utils/stored-answer";
import { type LessonStepCheckInput, type LessonStepCheckResult } from "./contract";
import { type PlayableLibraryStep } from "./playable-lesson";

const EXPECTED_ANSWER_MS: Partial<Record<StepKind, number>> = {
  activity: 45_000,
  challenge: 300_000,
  spokenAnswer: 30_000,
  typedAnswer: 60_000,
};

export type LessonStepCheckOutcome =
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "invalid" }
  | { status: "notFound" }
  | { status: "runEnded" }
  | { status: "unauthorized" };

/** Model grading is allowed only for answers that can still be recorded and remain under the daily cap. */
async function gradeRunAnswer({
  answer,
  isRecorded,
  lesson,
  step,
  userId,
}: Omit<Parameters<typeof gradeLessonAnswer>[0], "useModel"> & { isRecorded: boolean }) {
  const useModel =
    step.kind === "typedAnswer" &&
    isRecorded &&
    (await claimModelGrade({ question: { stepId: step.id }, userId }));

  return gradeLessonAnswer({ answer, lesson, step, useModel, userId });
}

type PlayableStepRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

async function recordCheck({
  attemptId,
  input,
  receivedAt,
  row,
  run,
  skillId,
  step,
  timeZone,
  userId,
  verdict,
}: {
  attemptId?: string;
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
    step: { ...row, kind: answeredKind },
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

async function loadSavedCheck({
  key,
  stepId,
  userId,
}: {
  key?: string;
  stepId: string;
  userId: string;
}) {
  const attemptId = key ? getAnswerAttemptId({ key, questionId: stepId, userId }) : undefined;
  return { attemptId, saved: attemptId ? await findSavedAttempt({ attemptId, userId }) : null };
}

/** Requires an open lesson run; reuse attemptId to replay its saved verdict. Over-cap or unrecognized code-only answers are not recorded. */
export async function checkLessonStep({
  input,
  stepId,
}: {
  input: LessonStepCheckInput;
  stepId: string;
}): Promise<LessonStepCheckOutcome> {
  // Capture arrival before authentication or grading can reorder concurrent answers.
  const receivedAt = new Date();
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const row = isUuid(stepId) && (await findPlayableStepRow({ stepId, userId }));
  const run = row && (await findLessonRun({ lessonId: row.lessonId, runId: input.runId, userId }));

  if (!row || !run) {
    return { status: "notFound" };
  }

  const outcome = await checkRunStep({ input, receivedAt, row, run, stepId, userId });

  // A typed answer's corrections quote the learner's words as they wrote them.
  return outcome.status === "checked"
    ? {
        ...outcome,
        result: await inLearnerScript(outcome.result, {
          fresh: true,
          language: row.lesson.targetLanguage,
          learnerText: ["wrong"],
          userId,
        }),
      }
    : outcome;
}

async function checkRunStep({
  input,
  receivedAt,
  row,
  run,
  stepId,
  userId,
}: {
  input: LessonStepCheckInput;
  receivedAt: Date;
  row: PlayableStepRow;
  run: NonNullable<Awaited<ReturnType<typeof findLessonRun>>>;
  stepId: string;
  userId: string;
}): Promise<LessonStepCheckOutcome> {
  const { attemptId, saved } = await loadSavedCheck({ key: input.attemptId, stepId, userId });

  // Saved answers remain replayable after their run ends. A refused answer moved past nothing, so
  // it leaves the lesson's held takes to the run still open.
  if (run.endedAt && !saved) {
    return { status: "runEnded" };
  }

  await countLessonTakesMovedPast({
    lessonId: row.lessonId,
    receivedAt,
    replayed: saved !== null,
    userId,
  });

  const loaded = await loadStepToCheck({ row, saved });

  if ("outcome" in loaded) {
    return loaded.outcome;
  }

  const { step } = loaded;

  const answer = await resolveMeasuredOutput({
    answer: toStoredAnswer({ answer: input.answer, language: row.lesson.targetLanguage, step }),
    savedAnswer: saved?.answer,
    step,
    userId,
  });

  if (!answer) {
    return { status: "invalid" };
  }

  const isRecorded =
    !saved &&
    (await findClosingAnswer({
      attemptId,
      lessonId: row.lessonId,
      stepId: row.id,
      until: run.startedAt,
      userId,
    })) === null;

  const verdict = await gradeRunAnswer({ answer, isRecorded, lesson: row.lesson, step, userId });

  const excused = saved ? null : await excuseFixedAnswer({ run, screen: row, verdict });

  if (excused || !verdict) {
    return excused
      ? { result: toCheckResult({ savedMistake: false, verdict: excused }), status: "checked" }
      : { status: "invalid" };
  }

  if (saved) {
    return {
      result: checkSaved({
        fromCode: true,
        hasQuestion: getStepQuestion(step) !== null,
        saved,
        verdict,
      }),
      status: "checked",
    };
  }

  if (!isRecorded || !verdict.checked) {
    return { result: toCheckResult({ savedMistake: false, verdict }), status: "checked" };
  }

  return recordCheck({
    attemptId,
    input: { ...input, answer },
    receivedAt,
    row,
    run,
    skillId: getAnswerSkillId({
      lessonSkillIds: row.lesson.skills.map((skill) => skill.skillId),
      stepSkillId: row.skillId,
    }),
    step,
    timeZone: await getLearnerTimeZone({ timeZone: input.timeZone, userId }),
    userId,
    verdict,
  });
}
