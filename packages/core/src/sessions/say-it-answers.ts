import "server-only";
import { type Attempt, type TransactionClient, prisma } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { claimUsage } from "../entitlements/claim-usage";
import {
  loadLanguageStepEvidence,
  writeLanguageStepEvidence,
} from "../language/levels/record-language-evidence";
import { schedulePronunciationReviews } from "../language/pronunciation/schedule-pronunciation-reviews";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { runAnswerGrade } from "../learner/_utils/run-answer-grade";
import {
  SPOKEN_EVIDENCE_SCORE,
  gradeSpokenRecording,
} from "../library/language/_utils/grade-spoken-recording";
import {
  type SpokenAudio,
  isValidSpokenAudio,
} from "../library/language/_utils/hear-spoken-sentence";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
} from "../library/language/spoken-answer-contract";
import { recordingGradeSchema } from "../mistakes/_utils/spoken-practice-grade";
import { recordSessionAttempt } from "./_utils/record-session-attempt";
import { type FoundSayIt, findSayIt, toSayItAnswer, trackSayIt } from "./_utils/say-it-answer";

/** The grade a recording got, read back for a repeated or a second take on an answered say-it. */
async function readSavedGrade(attempt: Attempt): Promise<SpokenAnswerGrade | null> {
  const saved = await prisma.modelGrade.findUnique({ where: { id: attempt.id } });

  const grade = recordingGradeSchema.safeParse(
    isJsonObject(saved?.result) ? saved.result.grade : null,
  );

  return grade.success ? { ...grade.data, attemptId: attempt.id } : null;
}

async function replaySpokenSayIt(found: FoundSayIt): Promise<GradeSpokenAnswerResult | null> {
  const attemptId = found.sayIt.attemptId;
  const attempt = attemptId ? await prisma.attempt.findUnique({ where: { id: attemptId } }) : null;

  if (!attempt) {
    return null;
  }

  const grade = await readSavedGrade(attempt);
  return grade ? { grade, status: "graded" } : { status: "notFound" };
}

async function recordSpokenSayIt({
  attemptId,
  fields,
  found,
  grade,
}: {
  attemptId: string;
  fields: SpokenAnswerFields;
  found: FoundSayIt;
  grade: Omit<SpokenAnswerGrade, "attemptId" | "practice">;
}): Promise<GradeSpokenAnswerResult> {
  const { lesson, userId } = found;
  const { content } = lesson.step;

  const evidence = await loadLanguageStepEvidence({
    isCorrect: grade.score >= SPOKEN_EVIDENCE_SCORE,
    lesson: { level: lesson.level, targetLanguage: lesson.targetLanguage },
    step: { kind: "spokenAnswer", wordId: null },
    userId,
  });

  const recorded = await recordSessionAttempt({
    blockId: found.block.id,
    input: toSayItAnswer({
      answer: { kind: "spoken", transcript: grade.transcript },
      attemptId,
      found,
      graded: {
        answerText: grade.transcript,
        durationMs: fields.practiceDurationMs ?? fields.durationMs,
        explanation: grade.explanation,
        isCorrect: grade.isCorrect,
        score: grade.score,
      },
    }),
    withAnswer: evidence
      ? (transaction: TransactionClient) => writeLanguageStepEvidence(transaction, evidence)
      : undefined,
  });

  if (recorded.status !== "ready") {
    const answered = await findSayIt({
      blockId: found.block.id,
      sessionId: found.session.id,
      stepId: lesson.step.id,
    });

    return answered.status === "ready"
      ? ((await replaySpokenSayIt(answered)) ?? { status: "notFound" })
      : answered;
  }

  if (recorded.created) {
    await schedulePronunciationReviews({
      missedIn: content.targetText,
      targetLanguage: content.language,
      timeZone: found.timeZone,
      userId,
      userLanguage: lesson.language,
      words: grade.wordsToPractice.map((word) => word.text),
    });

    trackSayIt({
      charged: true,
      fallback: null,
      found,
      isCorrect: grade.isCorrect,
      mode: "spoken",
    });
  }

  return { grade: { ...grade, attemptId: recorded.recorded.attempt.id }, status: "graded" };
}

/**
 * A recording of an active block's say-it, graded once: a repeat of the same take, or another take
 * after it was answered, gets the saved result without a second help check. Never a lesson answer.
 */
export async function gradeSayIt({
  audio,
  fields,
  stepId,
}: {
  audio: SpokenAudio;
  fields: SpokenAnswerFields;
  stepId: string;
}): Promise<GradeSpokenAnswerResult> {
  const found = await findSayIt({
    blockId: fields.blockId,
    sessionId: fields.studySessionId,
    stepId,
    timeZone: fields.timeZone,
  });

  if (found.status !== "ready") {
    return found;
  }

  const replayed = await replaySpokenSayIt(found);

  if (replayed) {
    return replayed;
  }

  if (!fields.attemptId || found.block.status !== "active") {
    return { status: "notFound" };
  }

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "invalidAudio" };
  }

  const { lesson, userId } = found;

  const attemptId = getAnswerAttemptId({
    key: fields.attemptId,
    questionId: `say-it:${found.block.id}`,
    userId,
  });

  const usage = await claimUsage({ kind: "assist", targetId: attemptId });

  if (usage.status !== "allowed") {
    return usage;
  }

  const graded = await runAnswerGrade({
    attemptId,
    cacheWithoutModelClaim: true,
    grade: () =>
      gradeSpokenRecording({
        audio,
        cacheExplanation: false,
        micStartupMs: fields.micStartupMs,
        step: {
          id: lesson.step.id,
          learnerLanguage: lesson.language,
          romanization: lesson.step.content.romanization,
          storedContent: lesson.step.content,
          targetLanguage: lesson.step.content.language,
          targetText: lesson.step.content.targetText,
        },
        userId,
      }),
    questionId: lesson.step.id,
    userId,
  });

  if (graded.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  if (graded.result.status === "missedStart") {
    return { status: "missedStart" };
  }

  if (graded.result.status === "noSpeech" || graded.result.grade === null) {
    return { status: "noSpeech" };
  }

  const grade = recordingGradeSchema.parse(graded.result.grade);
  return recordSpokenSayIt({ attemptId, fields, found, grade });
}
