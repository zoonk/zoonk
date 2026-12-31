import "server-only";
import { Buffer } from "node:buffer";
import { safeAsync } from "@zoonk/utils/error";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { logWarning } from "@zoonk/utils/logger";
import { settleWithin } from "@zoonk/utils/timeout";
import { z } from "zod";
import { canStartUsage } from "../../entitlements/_utils/check-usage";
import { getEntitlementViewer } from "../../entitlements/_utils/entitlement-viewer";
import { runMetered } from "../../entitlements/run-metered";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { writingFeedbackSchema } from "../../library/activities/activity-readings";
import { type ActivityContentFor } from "../../library/activities/activity-templates";
import { MAX_ANSWER_TEXT } from "../../library/activities/answer-limits";
import { findTaught } from "../../library/activities/find-taught";
import { readPlayedMs } from "../../library/language/_utils/played-length";
import { MAX_SPOKEN_AUDIO_BYTES } from "../../library/language/spoken-answer-contract";
import { type LessonStepCheckOutcome } from "../check-lesson-step";
import { type LessonStepCheckInput, type LessonStepCheckResult } from "../contract";
import { type PlayableLibraryStep } from "../playable-lesson";
import { assessSketch } from "./assess-sketch";
import { NOT_CHECKED, toCheckResult } from "./check-results";
import { loadProgressRuns } from "./lesson-runs";
import { practiceAnswers } from "./practice-answers";
import { FEEDBACK_TIMEOUT_MS } from "./practice-feedback";
import { recordCompletion } from "./record-lesson-check";
import { excuseUncheckedAnswer, isDeferrablePractice } from "./unchecked-answers";

const MAX_TAKE_MS = 31_000;
const heard = z.object({ feedback: writingFeedbackSchema.nullable(), transcript: z.string() });

type Submission = Pick<
  Parameters<typeof recordCompletion>[0],
  "attemptId" | "organizationId" | "receivedAt" | "row" | "run" | "userId"
> & { input: LessonStepCheckInput; step: PlayableLibraryStep; isRecorded: boolean };

export function needsPerformanceCheck(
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

function pending(practiceStatus: LessonStepCheckResult["practiceStatus"]): LessonStepCheckOutcome {
  return {
    result: { ...toCheckResult({ savedMistake: false, verdict: NOT_CHECKED }), practiceStatus },
    status: "checked",
  };
}

async function defer({ run, row, userId, input }: Submission) {
  if (!run.endedAt && input.retryRound === undefined) {
    await excuseUncheckedAnswer({ deferred: true, runId: run.id, stepId: row.id, userId });
  }

  return pending("deferred");
}

async function transcribe(
  audio: Uint8Array,
  content: ActivityContentFor<"speak">,
  { row, userId }: Submission,
) {
  const { transcribeSpeech } = await import("@zoonk/ai/tasks/language/transcribe-speech");
  const analytics = { contentScope: "personal" as const, distinctId: userId };
  const { language } = row.lesson;
  const { data } = await transcribeSpeech({ analytics, audio, language, practice: true });
  const transcript = data.text.trim();

  if (!/[\p{L}\p{N}]/u.test(transcript)) {
    return { feedback: null, transcript: "" };
  }

  const { sample, situation } = content.fields;

  const { data: result, error } = await safeAsync(() =>
    settleWithin({
      ms: FEEDBACK_TIMEOUT_MS,
      request: async () => {
        const [{ giveWritingFeedback }, taught] = await Promise.all([
          import("@zoonk/ai/tasks/grading/writing-feedback"),
          findTaught(row),
        ]);

        const response = await giveWritingFeedback({
          analytics,
          language,
          lesson: [
            ...taught,
            ...(content.check.kind === "explore" ? [content.check.explanation] : []),
          ],
          parts: [{ label: situation, sample, text: transcript }],
          prompt: content.prompt,
          situation,
          spoken: true,
        });

        return response.data;
      },
    }),
  );

  if (error) {
    logWarning("Could not explain a spoken practice.", error);
  }

  return { feedback: result?.status === "settled" ? result.value : null, transcript };
}

function invalidAction({ input, step }: Submission) {
  const { practiceAction, recording } = input;

  return (
    !isDeferrablePractice(step) ||
    !practiceAction ||
    (practiceAction === "record") !== Boolean(recording) ||
    input.answer.kind !== "activity" ||
    input.answer.answer.kind !== "assignment" ||
    Object.keys(input.answer.answer.pairs).length > 0
  );
}

async function validAttempt({
  input,
  isRecorded,
  organizationId,
  row,
  run,
  step,
  userId,
}: Submission) {
  if (run.endedAt) {
    return true;
  }

  if (input.retryRound === undefined) {
    return isRecorded;
  }

  if (input.retryRound !== 0) {
    return false;
  }

  const runs = await loadProgressRuns({
    lessonId: row.lessonId,
    organizationId,
    until: run.startedAt,
    userId,
  });

  return practiceAnswers(runs).some((item) => item.stepId === step.id && !item.retryOf);
}

async function checkSketch(
  submission: Submission,
  content: ActivityContentFor<"sketch">,
): Promise<LessonStepCheckOutcome> {
  const { input } = submission;
  const { retryRound } = input;

  if (input.recording || !input.attemptId || !(await validAttempt(submission))) {
    return { status: "invalid" };
  }

  const grade = await assessSketch({ ...submission, content });

  if (grade.status !== "ready") {
    return grade;
  }

  return recordCompletion({
    ...submission,
    answer: grade.grade.answer,
    retryRound,
    verdict: grade.grade.verdict,
  });
}

export async function checkPerformance(submission: Submission): Promise<LessonStepCheckOutcome> {
  const { input, step, run } = submission;
  const { practiceAction, recording, retryRound } = input;

  if (step.kind === "activity" && step.content.template === "sketch" && !practiceAction) {
    return checkSketch(submission, step.content);
  }

  if (step.kind !== "activity" || invalidAction(submission)) {
    return { status: "invalid" };
  }

  if (
    run.endedAt &&
    step.content.template !== "sketch" &&
    (retryRound !== undefined || practiceAnswers([run]).some((item) => item.stepId === step.id))
  ) {
    return { status: "runEnded" };
  }

  if (practiceAction === "defer") {
    return defer(submission);
  }

  const { content } = step;

  if (practiceAction === "prepare") {
    return prepare(submission);
  }

  if (
    content.template !== "speak" ||
    !recording ||
    !input.attemptId ||
    !(await validAttempt(submission))
  ) {
    return { status: "invalid" };
  }

  const audio = Buffer.from(recording, "base64");

  if (audio.length === 0 || audio.length > MAX_SPOKEN_AUDIO_BYTES) {
    return { status: "invalid" };
  }

  const duration = await readPlayedMs(audio);

  if (!duration || duration > MAX_TAKE_MS) {
    return { status: "invalid" };
  }

  return gradeRecording(submission, audio, content);
}

async function prepare(submission: Submission) {
  const { step } = submission;

  if (step.kind === "activity" && step.content.template === "sketch") {
    return pending("ready");
  }

  const viewer = await getEntitlementViewer();

  return viewer &&
    (await canStartUsage({
      kind: "assist",
      now: new Date(),
      subject: { lessonId: submission.row.lessonId },
      viewer,
    }))
    ? pending("ready")
    : defer(submission);
}

async function gradeRecording(
  submission: Submission,
  audio: Uint8Array,
  content: ActivityContentFor<"speak">,
): Promise<LessonStepCheckOutcome> {
  const {
    step,
    attemptId,
    userId,
    input: { retryRound },
  } = submission;

  const graded = await runAnswerGrade<{ status: "deferred" | "retryable" }>({
    acceptsSaved: (value) => heard.safeParse(value).success,
    attemptId,
    cacheWithoutModelClaim: true,
    grade: async () => {
      const { data: charge, error } = await safeAsync(() =>
        runMetered({
          kind: "assist",
          requestId: getHashedUuid(`speak:${attemptId}`),
          run: () => transcribe(audio, content, submission),
          subject: { lessonId: submission.row.lessonId },
        }),
      );

      if (error) {
        logWarning("Could not transcribe a spoken practice.", error);
      }

      if (!charge || charge.status === "alreadyAsked") {
        return { refusal: { status: "retryable" as const } };
      }

      if (charge.status !== "ready") {
        return { refusal: { status: "deferred" as const } };
      }

      return { result: charge.value };
    },
    questionId: step.id,
    userId,
  });

  if (graded.status === "deferred") {
    return defer(submission);
  }

  if (graded.status !== "ready") {
    return { status: "retryable" };
  }

  const { transcript, feedback } = heard.parse(graded.result);

  if (!transcript) {
    return pending("noSpeech");
  }

  if (transcript.length > MAX_ANSWER_TEXT) {
    return { status: "invalid" };
  }

  return recordCompletion({
    ...submission,
    answer: { answer: { kind: "assignment", pairs: { transcript } }, kind: "activity" },
    retryRound,
    verdict: {
      ...NOT_CHECKED,
      answerText: transcript,
      feedback: content.check.kind === "explore" ? content.check.explanation : null,
      readings: { kind: "speak", transcript, ...(feedback && { feedback }) },
    },
  });
}
