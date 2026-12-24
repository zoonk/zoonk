import "server-only";
import { and, or, prisma } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";
import { isUuid } from "@zoonk/utils/uuid";
import { type RefusedUsage } from "../../entitlements/contract";
import { runMetered } from "../../entitlements/run-metered";
import { getAnswerAttemptId } from "../../learner/_utils/answer-once";
import { getLearnerTimeZone } from "../../learner/_utils/goal-time-zone";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { type RecordingRefusal } from "../../library/language/_utils/grade-spoken-recording";
import { hearSpokenSentence } from "../../library/language/_utils/hear-spoken-sentence";
import { type SpokenAudio, isValidSpokenAudio } from "../../library/language/_utils/spoken-audio";
import { hasMissedStart } from "../../library/language/spoken-answer-match";
import { saveDayBeforeActivity } from "../../sessions/save-day-before-activity";
import { countHeldTakes } from "../../spoken-takes/_utils/count-held-takes";
import {
  DISPUTED_REVIEW_GRADE,
  namesGradedRecording,
  toGradedRecording,
} from "../../spoken-takes/_utils/held-takes";
import { getLearnerSession } from "../../users/get-session";
import { inLearnerScript } from "../reading-script/_utils/learner-script";
import { findFinishedPronunciationRound } from "./_utils/finished-round";
import { heardTakeSchema, recordOrHoldTake } from "./_utils/record-or-hold-take";
import { type PronunciationAnswer } from "./_utils/record-pronunciation-answer";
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

async function replayFinishedRoundGrade({
  recordingId,
  userId,
}: {
  recordingId: string;
  userId: string;
}): Promise<AnswerPronunciationReviewResult> {
  const saved = await prisma.orm.public.ModelGrade.where({ id: recordingId, userId }).first();
  const result = saved?.result;

  if (!isJsonObject(result)) {
    return { status: "notFound" };
  }

  if (result.status === "graded" && isJsonObject(result.grade)) {
    return {
      grade: pronunciationAnswerGradeSchema.parse({ ...result.grade, disputeId: null }),
      status: "graded",
    };
  }

  const heard = heardTakeSchema.safeParse(result);

  if (
    !heard.success ||
    !(await prisma.orm.public.Attempt.where({ id: recordingId, userId }).first())
  ) {
    return { status: "notFound" };
  }

  return {
    grade: {
      attemptId: recordingId,
      disputeId: null,
      isCorrect: heard.data.answer.isCorrect,
      pieces: heard.data.pieces,
    },
    status: "graded",
  };
}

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

function toReviewResult({ grade, status }: JsonObject): AnswerPronunciationReviewResult {
  if (status === "notFound" || status === DISPUTED_REVIEW_GRADE.status) {
    return { status: "notFound" };
  }

  return status === "noSpeech" || status === "missedStart"
    ? { status }
    : {
        grade: pronunciationAnswerGradeSchema.parse(
          isJsonObject(grade) ? { disputeId: null, ...grade } : grade,
        ),
        status: "graded",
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
  const session = await getLearnerSession();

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

  const review = await prisma.orm.public.PronunciationReview.where({ id: reviewId, userId })
    .include("sentence")
    .include("word")
    .first();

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

  const recordingId = getAnswerAttemptId({
    key: fields.attemptId,
    questionId: `pronunciation-recording:${review.id}`,
    userId,
  });

  if (await findFinishedPronunciationRound({ roundId: fields.roundId, userId })) {
    return replayFinishedRoundGrade({ recordingId, userId });
  }

  await saveDayBeforeActivity({
    goalId: fields.goalId,
    language: review.language,
    timeZone: fields.timeZone,
    userId,
  });

  const claim = {
    attemptId: recordingId,
    cacheWithoutModelClaim: true,
    questionId: review.id,
    userId,
  };

  let result = await runAnswerGrade({
    ...claim,
    acceptsSaved: (saved) => namesGradedRecording(saved, "heard"),
    grade: async (): Promise<RecordingRefusal | { result: JsonObject }> => {
      const heard = await runMetered({
        kind: "assist",
        run: () => gradeTake({ audio, fields, pieces, review, sentence, userId }),
      });

      if (heard.status !== "ready") {
        return { refusal: heard };
      }

      const take = heard.value;

      // A new answer moves past the round's previous takes and earlier takes of the same word.
      await countHeldTakes({
        userId,
        where: (row) =>
          and(
            or(row.questionId.eq(review.id), row.roundId.eq(fields.roundId)),
            row.createdAt.lt(receivedAt),
            row.id.neq(recordingId),
            row.surface.eq("review"),
          ),
      });

      if (take.status !== "graded") {
        return { result: { status: take.status } };
      }

      const answer: PronunciationAnswer = {
        answeredAt: receivedAt.toISOString(),
        durationMs: fields.durationMs,
        goalId: fields.goalId,
        isCorrect: take.graded.isCorrect,
        roundId: fields.roundId,
        score: take.graded.score,
        timeZone: await getLearnerTimeZone({ timeZone: fields.timeZone, userId }),
        transcript: take.transcript,
      };

      return {
        result: {
          answer,
          pieces: take.graded.pieces,
          recording: toGradedRecording(audio),
          status: "heard",
          words: take.words.map((word) => ({ ...word })),
        },
      };
    },
  });

  if (result.status === "ready" && result.result.status === "heard") {
    const heard = heardTakeSchema.parse(result.result);

    result = await runAnswerGrade({
      ...claim,
      acceptsSaved: (saved) => saved.status !== "heard",
      grade: async (): Promise<{ result: JsonObject }> => {
        const grade = await recordOrHoldTake({ heard, recordingId, review, sentence, userId });
        return { result: grade ? { grade, status: "graded" } : { status: "notFound" } };
      },
    });
  }

  if (result.status === "retryable") {
    return { retryAfterSeconds: 1, status: "slowDown" };
  }

  if (result.status !== "ready") {
    return result;
  }

  return inLearnerScript(toReviewResult(result.result), {
    fresh: true,
    language: review.language,
    learnerText: ["heard"],
    userId,
  });
}
