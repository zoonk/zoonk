import "server-only";
import { prisma } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { claimUsage } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { persistLearnerAnswer, publishLearnerAnswer } from "../../learner/record-learner-answer";
import {
  type SpokenAudio,
  hearSpokenSentence,
  isValidSpokenAudio,
} from "../../library/language/_utils/hear-spoken-sentence";
import { hasMissedStart } from "../../library/language/spoken-answer-match";
import { saveDayBeforeActivity } from "../../sessions/ensure-study-session";
import { getSession } from "../../users/get-session";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import {
  type PronunciationAnswerFields,
  type PronunciationAnswerGrade,
  pronunciationAnswerGradeSchema,
} from "./pronunciation-contract";
import { nextPronunciationReview } from "./pronunciation-rules";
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

  return { graded, status: "graded" as const, transcript };
}

/**
 * The answer, the word's next review and the saved grade commit together, so a retry of the same
 * recording finds the grade and never records or schedules it twice.
 */
async function recordTake({
  fields,
  recordingId,
  review,
  take,
  userId,
}: {
  fields: PronunciationAnswerFields;
  recordingId: string;
  review: { id: string; language: string; stage: number; userLanguage: string };
  take: { graded: ReturnType<typeof gradeSentencePieces>; transcript: string };
  userId: string;
}): Promise<PronunciationAnswerGrade> {
  const timeZone = await getLearnerTimeZone({ timeZone: fields.timeZone, userId });
  const now = new Date();
  const { graded, transcript } = take;

  const next = nextPronunciationReview({
    isCorrect: graded.isCorrect,
    now,
    stage: review.stage,
    timeZone,
  });

  const { events, grade } = await writeLearnerChange({ planInputs: true, userId }, async (tx) => {
    const answered = await persistLearnerAnswer({
      input: {
        answer: {
          kind: "spoken",
          pronunciationReviewId: review.id,
          roundId: fields.roundId,
          transcript,
        },
        answeredAt: now,
        attemptId: recordingId,
        graded: { durationMs: fields.durationMs, isCorrect: graded.isCorrect, score: graded.score },
        language: review.userLanguage,
        purpose: "learning",
        targetLanguage: review.language,
        timeZone,
        userId,
      },
      transaction: tx,
    });

    const saved = {
      attemptId: answered.recorded.attempt.id,
      isCorrect: graded.isCorrect,
      pieces: graded.pieces,
    };

    await Promise.all([
      tx.pronunciationReview.update({
        data: { ...next, lastReviewedAt: now },
        where: { id: review.id },
      }),
      tx.modelGrade.upsert({
        create: {
          id: recordingId,
          questionId: review.id,
          result: { grade: saved, status: "graded" },
          userId,
        },
        update: { result: { grade: saved, status: "graded" } },
        where: { id: recordingId },
      }),
    ]);

    return { ...answered, grade: saved };
  });

  publishLearnerAnswer({ events, userId });

  return grade;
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
      const take = await gradeTake({ audio, fields, pieces, review, sentence, userId });

      if (take.status !== "graded") {
        return { status: take.status };
      }

      const grade = await recordTake({ fields, recordingId, review, take, userId });
      return { grade, status: "graded" };
    },
    questionId: review.id,
    userId,
  });

  if (result.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  const { grade, status } = result.result;

  if (status === "noSpeech" || status === "missedStart") {
    return { status };
  }

  return inLearnerScript(
    { grade: pronunciationAnswerGradeSchema.parse(grade), status: "graded" } as const,
    { fresh: true, language: review.language, learnerText: ["heard"], userId },
  );
}
