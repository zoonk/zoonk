import "server-only";
import { type Attempt, type TransactionClient, prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { isJsonObject } from "@zoonk/utils/json";
import {
  loadSpokenAnswerEvidence,
  writeLanguageStepEvidence,
} from "../language/levels/record-language-evidence";
import {
  findPronunciationReviewWords,
  schedulePronunciationReviews,
} from "../language/pronunciation/schedule-pronunciation-reviews";
import { getAnswerAttemptId } from "../learner/_utils/answer-once";
import { releaseWorkClaim } from "../learner/_utils/work-claim";
import { gradeCachedRecording } from "../library/language/_utils/grade-cached-recording";
import {
  type SpokenAudio,
  isValidSpokenAudio,
} from "../library/language/_utils/hear-spoken-sentence";
import { TakeClips } from "../library/language/_utils/take-clips";
import {
  type GradeSpokenAnswerResult,
  type SpokenAnswerFields,
  type SpokenAnswerGrade,
  recordingGradeSchema,
} from "../library/language/spoken-answer-contract";
import { claimSayItGrade } from "./_utils/claim-say-it-grade";
import { recordSessionAttempt } from "./_utils/record-session-attempt";
import { type FoundSayIt, findSayIt, toSayItAnswer, trackSayIt } from "./_utils/say-it-answer";

async function readSavedGrade(attempt: Attempt): Promise<SpokenAnswerGrade | null> {
  const saved = await prisma.modelGrade.findUnique({ where: { id: attempt.id } });

  const grade = recordingGradeSchema.safeParse(
    isJsonObject(saved?.result) ? saved.result.grade : null,
  );

  return grade.success ? { ...grade.data, attemptId: attempt.id, disputeId: null } : null;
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
  charged,
  clips,
  fields,
  found,
  grade,
}: {
  attemptId: string;
  charged: boolean;
  clips: TakeClips;
  fields: SpokenAnswerFields;
  found: FoundSayIt;
  grade: Omit<SpokenAnswerGrade, "attemptId" | "disputeId" | "practice">;
}): Promise<GradeSpokenAnswerResult> {
  const { lesson, userId } = found;
  const { content } = lesson.step;

  const [evidence, reviewWords] = await Promise.all([
    loadSpokenAnswerEvidence({
      lesson: { level: lesson.level, targetLanguage: lesson.targetLanguage },
      score: grade.score,
      userId,
    }),
    findPronunciationReviewWords({
      lessonId: lesson.lessonId,
      missedIn: content.targetText,
      targetLanguage: content.language,
      words: grade.wordsToPractice.map((word) => word.text),
    }),
  ]);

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
    withAnswer: async (transaction: TransactionClient, attempt: Attempt) => {
      if (evidence) {
        await writeLanguageStepEvidence(transaction, evidence);
      }

      if (reviewWords) {
        await schedulePronunciationReviews(transaction, {
          found: reviewWords,
          now: attempt.answeredAt,
          timeZone: found.timeZone,
          userId,
          userLanguage: lesson.language,
        });
      }
    },
  });

  if (recorded.status !== "ready") {
    if (charged) {
      trackSayIt({
        charged,
        fallback: null,
        found,
        isCorrect: null,
        mode: "spoken",
        outcome: "superseded",
      });
    }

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
    trackSayIt({ charged, fallback: null, found, isCorrect: grade.isCorrect, mode: "spoken" });
  }

  return {
    grade: {
      ...grade,
      attemptId: recorded.recorded.attempt.id,
      disputeId: null,
      wordsToPractice:
        recorded.created && recorded.recorded.attempt.id === attemptId
          ? clips.forWords(grade.wordsToPractice)
          : grade.wordsToPractice,
    },
    status: "graded",
  };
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

  const claim = await claimSayItGrade({ attemptId, found });

  if (claim.status === "answered") {
    const current = await findSayIt({
      blockId: found.block.id,
      sessionId: found.session.id,
      stepId,
    });

    return current.status === "ready"
      ? ((await replaySpokenSayIt(current)) ?? { status: "notFound" })
      : current;
  }

  if (claim.status !== "claimed") {
    return claim;
  }

  try {
    const { data: result, error } = await safeAsync(async () => {
      const clips = new TakeClips();

      const graded = await gradeCachedRecording({
        attemptId,
        audio,
        cacheExplanation: false,
        clips,
        micStartupMs: fields.micStartupMs,
        step: {
          id: lesson.step.id,
          learnerLanguage: lesson.language,
          lessonId: lesson.lessonId,
          romanization: lesson.step.content.romanization,
          storedContent: lesson.step.content,
          targetLanguage: lesson.step.content.language,
          targetText: lesson.step.content.targetText,
        },
        userId,
      });

      return graded.status === "graded"
        ? recordSpokenSayIt({
            attemptId,
            charged: claim.charged,
            clips,
            fields,
            found,
            grade: graded.grade,
          })
        : graded;
    });

    if (error) {
      if (claim.charged) {
        trackSayIt({
          charged: true,
          fallback: null,
          found,
          isCorrect: null,
          mode: "spoken",
          outcome: "failed",
        });
      }

      throw error;
    }

    if (
      claim.charged &&
      (result.status === "noSpeech" ||
        result.status === "missedStart" ||
        result.status === "slowDown")
    ) {
      trackSayIt({
        charged: true,
        fallback: null,
        found,
        isCorrect: null,
        mode: "spoken",
        outcome: result.status,
      });
    }

    return result;
  } finally {
    await releaseWorkClaim(prisma, { claimedAt: claim.createdAt, key: claim.key });
  }
}
