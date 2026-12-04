import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { recordLearnerAnswer } from "../../learner/record-learner-answer";
import {
  type SpokenAudio,
  hearSpokenSentence,
  isValidSpokenAudio,
} from "../../library/language/_utils/hear-spoken-sentence";
import { hasMissedStart } from "../../library/language/spoken-answer-match";
import { saveDayBeforeActivity } from "../../sessions/ensure-study-session";
import { getSession } from "../../users/get-session";
import {
  type PronunciationAnswerFields,
  type PronunciationAnswerGrade,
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

  const usage = await claimAssist();

  if (usage.status !== "allowed") {
    return usage;
  }

  const take = await gradeTake({ audio, fields, pieces, review, sentence, userId });

  if (take.status !== "graded") {
    return take;
  }

  const { graded, transcript } = take;

  const timeZone = await getLearnerTimeZone({ timeZone: fields.timeZone, userId });
  const now = new Date();

  const recorded = await recordLearnerAnswer({
    answer: {
      kind: "spoken",
      pronunciationReviewId: review.id,
      roundId: fields.roundId,
      transcript,
    },
    answeredAt: now,
    graded: { durationMs: fields.durationMs, isCorrect: graded.isCorrect, score: graded.score },
    language: review.userLanguage,
    purpose: "learning",
    targetLanguage: review.language,
    timeZone,
    userId,
  });

  const next = nextPronunciationReview({
    isCorrect: graded.isCorrect,
    now,
    stage: review.stage,
    timeZone,
  });

  await writeLearnerChange({ userId }, (tx) =>
    tx.pronunciationReview.update({
      data: { ...next, lastReviewedAt: now },
      where: { id: review.id },
    }),
  );

  return {
    grade: { attemptId: recorded.attempt.id, isCorrect: graded.isCorrect, pieces: graded.pieces },
    status: "graded",
  };
}
