import { isUuid } from "@zoonk/utils/uuid";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import "server-only";
import { getLearnerTimeZone } from "../learner/_utils/goal-time-zone";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { countLessonTakesMovedPast } from "../spoken-takes/_utils/count-held-takes";
import { findClosingAnswer, findRunAttempt } from "./_utils/answer-recording";
import { answeredFrom, finishedSinceAnswer } from "./_utils/answered-before-run";
import { assignedStep } from "./_utils/assigned-step";
import { checkPerformance } from "./_utils/check-performance";
import { checkSaved, toCheckResult } from "./_utils/check-results";
import { excuseFixedAnswer, loadStepToCheck } from "./_utils/fixed-screens";
import { gradeRunAnswer } from "./_utils/grade-run-answer";
import { findPlayableStepRow, getAnswerSkillId } from "./_utils/lesson-rows";
import { findLessonRun } from "./_utils/lesson-runs";
import { type PracticeAnswer, practiceAnswers } from "./_utils/practice-answers";
import { needsPrivateCheck } from "./_utils/private-check";
import { recordCheck, recordCompletion } from "./_utils/record-lesson-check";
import { recordsPlayedLesson } from "./_utils/record-played-lesson";
import { resolveMeasuredOutput } from "./_utils/resolve-measured-output";
import { getStepQuestion } from "./_utils/step-question";
import { toStoredAnswer } from "./_utils/stored-answer";
import { isDeferrablePractice, readDeferredStepIds } from "./_utils/unchecked-answers";
import {
  type LessonStepAnswer,
  type LessonStepCheckInput,
  type LessonStepCheckResult,
} from "./contract";
import { type PlayableLibraryStep } from "./playable-lesson";

export type LessonStepCheckOutcome =
  | { result: LessonStepCheckResult; status: "checked" }
  | { status: "invalid" }
  | { status: "notFound" }
  | { status: "retryable" }
  | { status: "runEnded" }
  | { status: "unauthorized" };

type PlayableStepRow = NonNullable<Awaited<ReturnType<typeof findPlayableStepRow>>>;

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
  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { organizationId, userId } = learner;
  const row = isUuid(stepId) && (await findPlayableStepRow({ stepId, userId }));

  const run =
    row &&
    (await findLessonRun({ lessonId: row.lessonId, organizationId, runId: input.runId, userId }));

  if (!row || !run) {
    return { status: "notFound" };
  }

  const outcome = await checkRunStep({ input, organizationId, receivedAt, row, run, userId });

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

type Submission = {
  input: LessonStepCheckInput;
  organizationId?: string;
  receivedAt: Date;
  row: PlayableStepRow;
  run: NonNullable<Awaited<ReturnType<typeof findLessonRun>>>;
  userId: string;
};

function needsPerformanceCheck(
  input: LessonStepCheckInput,
  { completed, step }: { completed: unknown; step: PlayableLibraryStep },
) {
  return (
    !completed &&
    Boolean(
      input.practiceAction ||
      input.recording ||
      (step.kind === "activity" &&
        (step.content.template === "speak" || step.content.template === "sketch")),
    )
  );
}

function isDrawing(answer: LessonStepAnswer) {
  return (
    answer.kind === "activity" &&
    (answer.answer.kind === "sketch" || answer.answer.kind === "sketchPhoto")
  );
}

function canReopen({ run, input, row }: Submission) {
  if (!run.endedAt || !readDeferredStepIds([run]).includes(row.id)) {
    return false;
  }

  const prior = practiceAnswers([run]).find((item) => item.stepId === row.id && !item.retryOf);

  if (!prior) {
    return input.retryRound === undefined;
  }

  return (
    isDrawing(prior.answer) &&
    (input.retryRound === 0 || (input.retryRound === undefined && isDrawing(input.answer)))
  );
}

function isInvalidRetry(input: LessonStepCheckInput, step: PlayableLibraryStep, saved: unknown) {
  return (
    input.retryRound !== undefined &&
    (step.kind !== "activity" || !step.content.practice || Boolean(saved))
  );
}

function isUnscoredActivity(step: PlayableLibraryStep, isRecorded: boolean, checked: boolean) {
  return isRecorded && !checked && step.kind === "activity";
}

async function checkRunStep(submission: Submission): Promise<LessonStepCheckOutcome> {
  const { input, organizationId, receivedAt, row, run, userId } = submission;
  const loaded = await loadSubmission(submission);

  if ("status" in loaded) {
    return loaded;
  }

  const { answer, step, attemptId, isRecorded, saved } = loaded;

  if (needsPerformanceCheck(input, loaded)) {
    return checkPerformance({ ...submission, attemptId, isRecorded, step });
  }

  const { retryRound } = input;
  const retry = retryRound !== undefined;

  const graded = await gradeRunAnswer({
    answer,
    attemptId,
    completed: loaded.completed,
    durationMs: input.durationMs,
    isRecorded,
    organizationId,
    row,
    run,
    savedIsCorrect: saved?.isCorrect,
    step,
    userId,
  });

  if (graded.status === "retryable") {
    return graded;
  }

  const ready = graded.status === "ready" ? graded.grade : null;

  const excused =
    saved || retry
      ? null
      : await excuseFixedAnswer({
          run: { startedAt: answeredFrom(submission) },
          screen: row,
          verdict: ready?.verdict ?? null,
        });

  if (excused || !ready) {
    return excused
      ? { result: toCheckResult({ savedMistake: false, verdict: excused }), status: "checked" }
      : { status: "invalid" };
  }

  const { verdict } = ready;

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

  if (!loaded.completed && (retry || isUnscoredActivity(step, isRecorded, verdict.checked))) {
    return recordCompletion({
      answer: ready.answer,
      attemptId,
      organizationId,
      receivedAt,
      retryRound,
      row,
      run,
      step,
      userId,
      verdict,
      withFirstAnswer: await recordsPlayedLesson({ ...submission, answer: ready.answer, step }),
    });
  }

  if (!isRecorded || !verdict.checked) {
    return { result: toCheckResult({ savedMistake: false, verdict }), status: "checked" };
  }

  return recordCheck({
    attemptId,
    input: { ...input, answer: ready.answer, durationMs: ready.durationMs },
    organizationId,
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

function unrecordedPrivateCheck(
  step: PlayableLibraryStep,
  recorded: boolean,
  replayed: boolean,
  retryRound?: number,
) {
  return needsPrivateCheck(step) && !recorded && !replayed && retryRound === undefined;
}

function invalidReplay(completed: PracticeAnswer, { input, row }: Submission, reopened: boolean) {
  const edited = reopened && completed.retryOf && isDrawing(completed.answer);
  const retry = input.retryRound !== undefined || Boolean(edited);

  return completed.stepId !== row.id || Boolean(completed.retryOf) !== retry;
}

async function loadSubmission(submission: Submission) {
  const { input, organizationId, receivedAt, row, run, userId } = submission;
  const stepId = row.id;
  const { attemptId, saved } = await findRunAttempt({ key: input.attemptId, run, stepId, userId });

  // Saved answers remain replayable after their run ends. A refused answer moved past nothing, so
  // it leaves the lesson's held takes to the run still open.
  const completed = practiceAnswers([run]).find((item) => item.id === attemptId);

  const reopened = canReopen(submission);

  if (completed && invalidReplay(completed, submission, reopened)) {
    return { status: "invalid" as const };
  }

  const replayed = Boolean(saved || completed);

  if (
    !replayed &&
    !reopened &&
    (run.endedAt || (await finishedSinceAnswer({ ...submission, lessonId: row.lessonId })))
  ) {
    return { status: "runEnded" as const };
  }

  if (!reopened && !input.practiceAction && input.retryRound === undefined) {
    await countLessonTakesMovedPast({ lessonId: row.lessonId, receivedAt, replayed, userId });
  }

  const loaded = await loadStepToCheck({ row, saved });

  if ("outcome" in loaded) {
    return loaded.outcome;
  }

  const step = await assignedStep({
    before: run.startedAt,
    learner: { organizationId, userId },
    row,
    step: loaded.step,
  });

  if (reopened && !isDeferrablePractice(step)) {
    return { status: "runEnded" as const };
  }

  if (isInvalidRetry(input, step, saved)) {
    return { status: "invalid" as const };
  }

  const answer = await resolveMeasuredOutput({
    answer:
      completed?.answer ??
      toStoredAnswer({ answer: input.answer, language: row.lesson.targetLanguage, step }),
    savedAnswer: saved?.answer,
    step,
    userId,
  });

  if (!answer) {
    return { status: "invalid" as const };
  }

  const isRecorded = await shouldRecord(submission, attemptId, saved, reopened);

  if (unrecordedPrivateCheck(step, isRecorded, replayed, input.retryRound)) {
    return { status: "invalid" as const };
  }

  return { answer, attemptId, completed, isRecorded, saved, step };
}

async function shouldRecord(
  { input, organizationId, row, run, userId }: Submission,
  attemptId: string,
  saved: unknown,
  reopened: boolean,
) {
  if (reopened) {
    return true;
  }

  if (input.practiceAction === "prepare" || input.practiceAction === "defer") {
    return false;
  }

  return (
    input.retryRound === undefined &&
    !saved &&
    (await findClosingAnswer({
      attemptId,
      lessonId: row.lessonId,
      organizationId,
      stepId: row.id,
      until: run.startedAt,
      userId,
    })) === null
  );
}
