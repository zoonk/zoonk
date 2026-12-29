import "server-only";
import { db } from "@zoonk/db";
import { after } from "next/server";
import { z } from "zod";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { type RecordedOutcome, type RefusedOutcome } from "../../learner/_utils/answer-once";
import { toLearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { findClosingAnswer } from "../../lesson-player/_utils/answer-recording";
import { findFixedScreenIds } from "../../lesson-player/_utils/fixed-screens";
import { findOpenLessonRun } from "../../lesson-player/_utils/lesson-runs";
import { gradeSpokenMistake } from "../../mistakes/grade-spoken-mistake";
import { gradeSayIt } from "../../sessions/say-it-answers";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import {
  gradedRecordingSchema,
  holdSpokenTake,
  namesGradedRecording,
} from "../../spoken-takes/_utils/held-takes";
import { getLearnerSession } from "../../users/get-session";
import { opensHere } from "../_utils/opens-here";
import { getLessonRecordingId, readCurrentLessonGrade } from "./_utils/cached-lesson-grade";
import { type SpokenStep, findSpokenStep } from "./_utils/find-spoken-step";
import {
  type RecordingRefusal,
  gradeSpokenRecording,
  readSpokenGrade,
} from "./_utils/grade-spoken-recording";
import {
  recordSpokenLessonAnswer,
  toSpokenLessonAnswer,
} from "./_utils/record-spoken-lesson-answer";
import { type SpokenAudio, isValidSpokenAudio } from "./_utils/spoken-audio";
import { TakeClips } from "./_utils/take-clips";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
  spokenAnswerGradeSchema,
} from "./spoken-answer-contract";

/** Apps built before `checked` require an attempt id, so the unsaved take gets one nothing saved. */
function notScored(
  grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">,
): SpokenAnswerGrade {
  return {
    ...grade,
    attemptId: crypto.randomUUID(),
    checked: false,
    disputeId: null,
    explanation: null,
    words: [],
    wordsToPractice: [],
  };
}

/** Speech isn't sent with its run, so the learner's open run of the lesson tells when they started. */
async function isFixedDuringRun({ step, userId }: { step: SpokenStep; userId: string }) {
  const run = await findOpenLessonRun({ lessonId: step.lessonId, userId });

  if (!run) {
    return false;
  }

  const fixed = await findFixedScreenIds({ screens: [step], startedAt: run.startedAt });
  return fixed.has(step.id);
}

async function findOwnStudySessionId({
  studySessionId,
  userId,
}: {
  studySessionId?: string;
  userId: string;
}): Promise<string | null> {
  if (!studySessionId) {
    return null;
  }

  const session = await db.query.studySessions.findFirst({
    columns: { id: true },
    where: { id: studySessionId, userId },
  });

  return session?.id ?? null;
}

function getSpokenAttemptId(outcome: RecordedOutcome | RefusedOutcome<string>): string {
  if (outcome.status === "refused") {
    return outcome.refusal;
  }

  return outcome.status === "saved" ? outcome.saved.id : outcome.recorded.attempt.id;
}

export async function gradeSpokenAnswer({
  audio,
  fields,
  stepId,
}: {
  audio: SpokenAudio;
  fields: SpokenAnswerFields;
  stepId: string;
}): Promise<GradeSpokenAnswerResult> {
  if (fields.mistakeId || fields.blockId) {
    return fields.mistakeId
      ? gradeSpokenMistake({ audio, fields, stepId })
      : gradeSayIt({ audio, fields, stepId });
  }

  const receivedAt = new Date();
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "invalidAudio" };
  }

  const learner = toLearnerScope(session);
  const step = await findSpokenStep({ stepId, userId });

  if (!step || !(await opensHere(learner, { id: step.lessonId, kind: "lesson" }))) {
    return { status: "notFound" };
  }

  const { attemptId: lessonRecordingKey } = fields;

  const recordingId = lessonRecordingKey
    ? await getLessonRecordingId({ lessonRecordingKey, stepId, userId })
    : crypto.randomUUID();

  const clips = new TakeClips();

  const hear = async (): Promise<
    | RecordingRefusal
    | Extract<GradeSpokenAnswerResult, { status: "graded" | "missedStart" | "noSpeech" }>
    | (z.infer<typeof heardRecordingSchema> & { status: "heard" })
  > => {
    const [heard, studySessionId] = await Promise.all([
      gradeSpokenRecording({ audio, clips, micStartupMs: fields.micStartupMs, step, userId }),
      findOwnStudySessionId({ studySessionId: fields.studySessionId, userId }),
    ]);

    if ("refusal" in heard || heard.status !== "graded") {
      return heard;
    }

    if (!heard.grade.isCorrect && (await isFixedDuringRun({ step, userId }))) {
      return { grade: notScored(heard.grade), status: "graded" as const };
    }

    return {
      durationMs: fields.durationMs,
      grade: { ...heard.grade, attemptId: recordingId },
      receivedAt: receivedAt.toISOString(),
      recording: heard.recording,
      status: "heard" as const,
      studySessionId,
      timeZone: getAnswerTimeZone({ goal: null, timeZone: fields.timeZone }),
      ...(fields.usedHelp && { usedHelp: true }),
    };
  };

  if (!lessonRecordingKey) {
    const heard = await hear();

    if ("refusal" in heard) {
      return heard.refusal;
    }

    return readSpokenGrade(
      heard.status === "heard" ? await countOrHold({ ...heard, step, userId }) : heard,
      { clips, language: step.targetLanguage, userId },
    );
  }

  const claim = {
    attemptId: recordingId,
    cacheWithoutModelClaim: true,
    questionId: step.id,
    userId,
  };

  let result = await runAnswerGrade({
    ...claim,
    acceptsSaved: (saved) => namesGradedRecording(saved, "heard"),
    grade: async () => {
      const heard = await hear();
      return "refusal" in heard ? heard : { result: { ...heard, lessonRecordingKey } };
    },
  });

  if (result.status === "ready" && result.result.status === "heard") {
    const heard = heardRecordingSchema.parse(result.result);

    result = await runAnswerGrade({
      ...claim,
      acceptsSaved: (saved) => saved.status !== "heard",
      grade: async () => ({
        result: { ...(await countOrHold({ ...heard, step, userId })), lessonRecordingKey },
      }),
    });
  }

  if (result.status !== "ready") {
    return result.status === "retryable" ? { retryAfterSeconds: 1, status: "slowDown" } : result;
  }

  return result.result.status === "noSpeech" || result.result.status === "missedStart"
    ? { status: result.result.status }
    : readSpokenGrade(
        {
          grade: await readCurrentLessonGrade({ grade: result.result.grade, userId }),
          status: "graded",
        },
        { clips, language: step.targetLanguage, userId },
      );
}

const heardRecordingSchema = z.object({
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

/**
 * A right take counts at once. A wrong one is held, so the learner can say they said it right,
 * unless another answer already closed the screen and it wouldn't count anyway. The lesson's
 * takes held before this one arrived count first, since the learner moved past them.
 */
async function countOrHold({
  durationMs,
  grade,
  receivedAt,
  recording,
  step,
  studySessionId,
  timeZone,
  usedHelp,
  userId,
}: z.infer<typeof heardRecordingSchema> & { step: SpokenStep; userId: string }): Promise<
  Extract<GradeSpokenAnswerResult, { status: "graded" }>
> {
  await countHeldTakes({
    userId,
    where: {
      createdAt: { lt: new Date(receivedAt) },
      id: { ne: grade.attemptId },
      lessonId: step.lessonId,
      surface: "lesson",
    },
  });

  trackTipShown({ explanation: grade.explanation, step, userId });

  const answer = await toSpokenLessonAnswer({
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
      words: grade.words,
      wordsToPractice: grade.wordsToPractice,
    },
    status: "graded" as const,
  });

  if (grade.isCorrect) {
    const outcome = await recordSpokenLessonAnswer({ answer, attemptId: grade.attemptId, userId });
    return shown(getSpokenAttemptId(outcome), null);
  }

  const closingAnswer = await findClosingAnswer({
    isCorrect: false,
    lessonId: step.lessonId,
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
    lessonId: step.lessonId,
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
