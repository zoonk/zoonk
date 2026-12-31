import "server-only";
import { db } from "@zoonk/db";
import { after } from "next/server";
import { z } from "zod";
import { trackLearnerEvents } from "../../../analytics/track-learner-event";
import { type RecordedOutcome, type RefusedOutcome } from "../../../learner/_utils/answer-once";
import { findClosingAnswer } from "../../../lesson-player/_utils/answer-recording";
import { type OpenedRun, findClosingOpenerAnswer } from "../../../lesson-player/_utils/opener-run";
import { countHeldTakes } from "../../../spoken-takes/_utils/count-held-takes";
import { gradedRecordingSchema, holdSpokenTake } from "../../../spoken-takes/_utils/held-takes";
import { type GradeSpokenAnswerResult, spokenAnswerGradeSchema } from "../spoken-answer-contract";
import { type SpokenStep } from "./find-spoken-step";
import { recordSpokenLessonAnswer, toSpokenLessonAnswer } from "./record-spoken-lesson-answer";

export const heardRecordingSchema = z.object({
  durationMs: z.number(),
  grade: spokenAnswerGradeSchema.omit({ disputeId: true }),
  receivedAt: z.string(),
  recording: gradedRecordingSchema,
  studySessionId: z.string().nullable(),
  timeZone: z.string(),
  usedHelp: z.boolean().optional(),
});

function trackTipShown({
  explanation,
  step,
  userId,
}: {
  explanation: string | null;
  step: SpokenStep;
  userId: string;
}) {
  if (explanation) {
    after(() =>
      trackLearnerEvents({
        events: [
          {
            name: "Pronunciation Tip Shown",
            properties: { skill_id: step.skillId, target_language: step.targetLanguage },
          },
        ],
        userId,
      }),
    );
  }
}

function getSpokenAttemptId(outcome: RecordedOutcome | RefusedOutcome<string>): string {
  if (outcome.status === "refused") {
    return outcome.refusal;
  }

  return outcome.status === "saved" ? outcome.saved.id : outcome.recorded.attempt.id;
}

/**
 * A right take counts at once. A wrong one is held, so the learner can say they said it right,
 * unless another answer already closed the screen and it wouldn't count anyway. The lesson's
 * takes held before this one arrived count first, since the learner moved past them.
 */
export async function countSpokenAnswer({
  durationMs,
  grade,
  opened,
  receivedAt,
  recording,
  step,
  studySessionId,
  timeZone,
  usedHelp,
  userId,
}: z.infer<typeof heardRecordingSchema> & {
  opened: OpenedRun | null;
  step: SpokenStep;
  userId: string;
}): Promise<Extract<GradeSpokenAnswerResult, { status: "graded" }>> {
  // An opener's take is held with the lesson it opens, whose next answer moves past it.
  const lessonId = opened?.lessonId ?? step.lessonId;

  await countHeldTakes({
    userId,
    where: {
      createdAt: { lt: new Date(receivedAt) },
      id: { ne: grade.attemptId },
      lessonId,
      surface: "lesson",
    },
  });

  trackTipShown({ explanation: grade.explanation, step, userId });

  const answer = await toSpokenLessonAnswer({
    ...(opened && {
      broughtBackBy: { lessonId, runStartedAt: opened.run.startedAt.toISOString() },
    }),
    durationMs,
    grade,
    receivedAt,
    step,
    studySessionId,
    timeZone,
    usedHelp,
    userId,
  });

  const shown = (attemptId: string, disputeId: string | null) => ({
    grade: {
      attemptId,
      disputeId,
      explanation: grade.explanation,
      isCorrect: grade.isCorrect,
      score: grade.score,
      transcript: grade.transcript,
      transcriptRomanization: grade.transcriptRomanization,
      words: grade.words,
      wordsToPractice: grade.wordsToPractice,
    },
    status: "graded" as const,
  });

  if (grade.isCorrect) {
    const outcome = await recordSpokenLessonAnswer({ answer, attemptId: grade.attemptId, userId });
    return shown(getSpokenAttemptId(outcome), null);
  }

  const closingAnswer = opened
    ? await findClosingOpenerAnswer({ client: db, opened, stepId: step.id, userId })
    : await findClosingAnswer({
        isCorrect: false,
        lessonId,
        stepId: step.id,
        until: new Date(receivedAt),
        userId,
      });

  if (closingAnswer) {
    return shown(closingAnswer, null);
  }

  const held = await holdSpokenTake({
    context: answer,
    id: grade.attemptId,
    language: step.targetLanguage,
    lessonId,
    questionId: step.id,
    recording,
    saidAt: new Date(receivedAt),
    surface: "lesson",
    targetText: step.targetText,
    transcript: grade.transcript,
    userId,
    userLanguage: step.learnerLanguage,
    words: grade.words,
  });

  return shown(grade.attemptId, held === "held" ? grade.attemptId : null);
}
