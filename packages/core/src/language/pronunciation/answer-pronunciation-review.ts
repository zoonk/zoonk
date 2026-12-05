import "server-only";
import { prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { claimUsage } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { publishLearnerAnswer } from "../../learner/record-learner-answer";
import {
  type SpokenAudio,
  hearSpokenSentence,
  isValidSpokenAudio,
} from "../../library/language/_utils/hear-spoken-sentence";
import { hasMissedStart } from "../../library/language/spoken-answer-match";
import { saveDayBeforeActivity } from "../../sessions/ensure-study-session";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import { holdSpokenTake, toGradedRecording } from "../../spoken-takes/_utils/held-takes";
import { getSession } from "../../users/get-session";
import {
  type PronunciationAnswer,
  writePronunciationAnswer,
} from "./_utils/record-pronunciation-answer";
import {
  type PronunciationAnswerFields,
  type PronunciationAnswerGrade,
  pronunciationAnswerGradeSchema,
} from "./pronunciation-contract";
import {
  type SentencePiece,
  gradeSentencePieces,
  saidOnlyTheWord,
  toSentencePieces,
} from "./sentence-pieces";

export type AnswerPronunciationReviewResult =
  | { grade: PronunciationAnswerGrade; status: "graded" }
  | RefusedUsage
  | { status: "invalidAudio" }
  | { status: "missedStart" }
  | { status: "noSpeech" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/**
 * Grades the review's word inside its sentence. A take of the word alone isn't graded: said alone,
 * a short word gives a listener nothing to go on.
 */
async function gradeTake({
  audio,
  fields,
  pieces,
  review,
  sentence,
  userId,
}: {
  audio: SpokenAudio;
  fields: PronunciationAnswerFields;
  pieces: SentencePiece[];
  review: { language: string; userLanguage: string; word: { word: string } };
  sentence: { romanization: string | null; sentence: string };
  userId: string;
}) {
  const { match, transcript } = await hearSpokenSentence({
    audio,
    check: "thorough",
    expected: sentence.sentence,
    language: review.language,
    learnerLanguage: review.userLanguage,
    romanization: sentence.romanization,
    userId,
  });

  const said = {
    language: review.language,
    sentence: sentence.sentence,
    transcript,
    word: review.word.word,
  };

  const graded = gradeSentencePieces({
    language: review.language,
    pieces,
    word: review.word.word,
    words: match.words,
  });

  const missedStart =
    !graded.isCorrect &&
    hasMissedStart({
      expected: sentence.sentence,
      heard: transcript,
      language: review.language,
      micStartupMs: fields.micStartupMs,
    });

  if (missedStart) {
    return { status: "missedStart" as const };
  }

  if (!match.normalizedHeard || saidOnlyTheWord(said)) {
    return { status: "noSpeech" as const };
  }

  return { graded, status: "graded" as const, transcript, words: match.words };
}

/**
 * The answer, the word's next review and the saved grade commit together, so a retry of the same
 * recording finds the grade and never records or schedules it twice.
 */
async function recordTake({
  answer,
  recordingId,
  reviewId,
  take,
  userId,
}: {
  answer: PronunciationAnswer;
  recordingId: string;
  reviewId: string;
  take: { graded: ReturnType<typeof gradeSentencePieces> };
  userId: string;
}): Promise<PronunciationAnswerGrade> {
  const { events, grade } = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const answered = await writePronunciationAnswer(tx, {
      answer,
      attemptId: recordingId,
      reviewId,
      userId,
    });

    const saved = {
      attemptId: answered?.recorded.attempt.id ?? recordingId,
      disputeId: null,
      isCorrect: take.graded.isCorrect,
      pieces: take.graded.pieces,
    };

    await tx.modelGrade.upsert({
      create: {
        id: recordingId,
        questionId: reviewId,
        result: { grade: saved, status: "graded" },
        userId,
      },
      update: { result: { grade: saved, status: "graded" } },
      where: { id: recordingId },
    });

    return { events: answered?.events ?? [], grade: saved };
  });

  publishLearnerAnswer({ events, userId });

  return grade;
}

/** A wrong take is held, so the learner can say they said it right before it counts. */
async function recordOrHoldTake({
  audio,
  fields,
  recordingId,
  review,
  sentence,
  take,
  userId,
}: {
  audio: SpokenAudio;
  fields: PronunciationAnswerFields;
  recordingId: string;
  review: { id: string; language: string; userLanguage: string; word: { word: string } };
  sentence: { sentence: string };
  take: Extract<Awaited<ReturnType<typeof gradeTake>>, { status: "graded" }>;
  userId: string;
}): Promise<PronunciationAnswerGrade> {
  const answer: PronunciationAnswer = {
    answeredAt: new Date().toISOString(),
    durationMs: fields.durationMs,
    isCorrect: take.graded.isCorrect,
    roundId: fields.roundId,
    score: take.graded.score,
    timeZone: await getLearnerTimeZone({ timeZone: fields.timeZone, userId }),
    transcript: take.transcript,
  };

  if (take.graded.isCorrect) {
    return recordTake({ answer, recordingId, reviewId: review.id, take, userId });
  }

  const held = await holdSpokenTake({
    context: answer,
    focusWord: review.word.word,
    id: recordingId,
    language: review.language,
    questionId: review.id,
    recording: toGradedRecording(audio),
    roundId: fields.roundId,
    saidAt: new Date(answer.answeredAt),
    surface: "review",
    targetText: sentence.sentence,
    transcript: take.transcript,
    userId,
    userLanguage: review.userLanguage,
    words: take.words,
  });

  return {
    attemptId: recordingId,
    disputeId: held === "held" ? recordingId : null,
    isCorrect: false,
    pieces: take.graded.pieces,
  };
}

export async function answerPronunciationReview({
  audio,
  fields,
  reviewId,
}: {
  audio: SpokenAudio;
  fields: PronunciationAnswerFields;
  reviewId: string;
}): Promise<AnswerPronunciationReviewResult> {
  const receivedAt = new Date();
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  if (!(await isValidSpokenAudio(audio))) {
    return { status: "invalidAudio" };
  }

  if (!isUuid(reviewId)) {
    return { status: "notFound" };
  }

  const review = await prisma.pronunciationReview.findFirst({
    include: { sentence: true, word: true },
    where: { id: reviewId, userId },
  });

  const sentence = review?.sentence;

  const pieces =
    review &&
    sentence &&
    toSentencePieces({
      language: review.language,
      sentence: sentence.sentence,
      word: review.word.word,
    });

  if (!review || !sentence || !pieces) {
    return { status: "notFound" };
  }

  await saveDayBeforeActivity({
    goalId: fields.goalId,
    language: review.language,
    timeZone: fields.timeZone,
    userId,
  });

  const recordingId = getAnswerAttemptId({
    key: fields.attemptId,
    questionId: `pronunciation-recording:${review.id}`,
    userId,
  });

  const usage = await claimUsage({ kind: "assist", targetId: recordingId });

  if (usage.status !== "allowed") {
    return usage;
  }

  const result = await runAnswerGrade({
    attemptId: recordingId,
    cacheWithoutModelClaim: true,
    grade: async (): Promise<JsonObject> => {
      // Saying the word again moves past this review's takes held before it; a replayed grade
      // moved past nothing new.
      await countHeldTakes({
        userId,
        where: {
          createdAt: { lt: receivedAt },
          id: { not: recordingId },
          questionId: review.id,
          surface: "review",
        },
      });

      const take = await gradeTake({ audio, fields, pieces, review, sentence, userId });

      if (take.status !== "graded") {
        return { status: take.status };
      }

      const grade = await recordOrHoldTake({
        audio,
        fields,
        recordingId,
        review,
        sentence,
        take,
        userId,
      });

      return { grade, status: "graded" };
    },
    questionId: review.id,
    userId,
  });

  if (result.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  const { grade, status } = result.result;

  return status === "noSpeech" || status === "missedStart"
    ? { status }
    : {
        grade: pronunciationAnswerGradeSchema.parse(
          isJsonObject(grade) ? { disputeId: null, ...grade } : grade,
        ),
        status: "graded",
      };
}
