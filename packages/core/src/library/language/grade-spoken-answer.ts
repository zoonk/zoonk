import "server-only";
import { db } from "@zoonk/db";
import { type z } from "zod";
import { toLearnerScope } from "../../learner/_utils/learner-scope";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { findFixedScreenIds } from "../../lesson-player/_utils/fixed-screens";
import { findOpenLessonRun } from "../../lesson-player/_utils/lesson-runs";
import { type OpenedRun } from "../../lesson-player/_utils/opener-run";
import { gradeSpokenMistake } from "../../mistakes/grade-spoken-mistake";
import { gradeBlockRecording } from "../../sessions/grade-block-recording";
import { namesGradedRecording } from "../../spoken-takes/_utils/held-takes";
import { getLearnerSession } from "../../users/get-session";
import { getLessonRecordingId, readCurrentLessonGrade } from "./_utils/cached-lesson-grade";
import { countSpokenAnswer, heardRecordingSchema } from "./_utils/count-spoken-answer";
import { findSpokenScreen } from "./_utils/find-spoken-screen";
import { type SpokenStep } from "./_utils/find-spoken-step";
import {
  type RecordingRefusal,
  gradeSpokenRecording,
  readSpokenGrade,
} from "./_utils/grade-spoken-recording";
import { readFromMemory } from "./_utils/read-from-memory";
import { type SpokenAudio, isValidSpokenAudio } from "./_utils/spoken-audio";
import { TakeClips } from "./_utils/take-clips";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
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

/**
 * The lesson's own speech isn't sent with its run, so the learner's open run of it tells when they
 * started.
 */
async function isFixedDuringRun({
  opened,
  step,
  userId,
}: {
  opened: OpenedRun | null;
  step: SpokenStep;
  userId: string;
}) {
  const run = opened?.run ?? (await findOpenLessonRun({ lessonId: step.lessonId, userId }));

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
      : gradeBlockRecording({ audio, fields, stepId });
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

  const screen = await findSpokenScreen({
    covered: fields.usedHelp !== undefined,
    learner: toLearnerScope(session),
    runId: fields.runId,
    stepId,
  });

  if (!screen) {
    return { status: "notFound" };
  }

  const { opened, step } = screen;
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
      gradeSpokenRecording({
        audio,
        clips,
        fromMemory: readFromMemory({ opened: opened !== null, step, usedHelp: fields.usedHelp }),
        micStartupMs: fields.micStartupMs,
        step,
        userId,
      }),
      opened ? null : findOwnStudySessionId({ studySessionId: fields.studySessionId, userId }),
    ]);

    if ("refusal" in heard || heard.status !== "graded") {
      return heard;
    }

    if (!heard.grade.isCorrect && (await isFixedDuringRun({ opened, step, userId }))) {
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
      ...(fields.usedHelp !== undefined && { usedHelp: fields.usedHelp }),
    };
  };

  if (!lessonRecordingKey) {
    const heard = await hear();

    if ("refusal" in heard) {
      return heard.refusal;
    }

    return readSpokenGrade(
      heard.status === "heard"
        ? await countSpokenAnswer({ ...heard, opened, step, userId })
        : heard,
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
        result: {
          ...(await countSpokenAnswer({ ...heard, opened, step, userId })),
          lessonRecordingKey,
        },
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
