import { type UsageDecision } from "@zoonk/core/entitlements/contract";
import { createErrorResponse, errors, httpStatus } from "./api-errors";
import { usageDecisionError } from "./lesson-player-errors";

export const studySessionErrorCodes = {
  alreadyAnswered: "ALREADY_ANSWERED",
  blockFinished: "BLOCK_FINISHED",
  blockNotActive: "BLOCK_NOT_ACTIVE",
  earlierFirst: "EARLIER_FIRST",
  goalNotActive: "GOAL_NOT_ACTIVE",
  invalidItem: "INVALID_ITEM",
  lessonNotFinished: "LESSON_NOT_FINISHED",
  noAnswers: "NO_ANSWERS",
  notSkippable: "STOP_NOT_SKIPPABLE",
  nothingToPractice: "NOTHING_TO_PRACTICE",
  plusRequired: "PLUS_REQUIRED",
  questionsNeeded: "QUESTIONS_NEEDED",
  unanswered: "UNANSWERED_QUESTIONS",
} as const;

type StudySessionRefusal =
  | { reason: "challenge" | "lessons"; status: "earlierFirst" }
  | { refusal: Exclude<UsageDecision, { status: "allowed" }>; status: "lessonRefused" }
  | {
      status:
        | "alreadyAnswered"
        | "blockFinished"
        | "blockNotActive"
        | "goalNotActive"
        | "invalidItem"
        | "lessonNotFinished"
        | "noAnswers"
        | "notFound"
        | "notSkippable"
        | "nothingToPractice"
        | "plusRequired"
        | "questionsNeeded"
        | "unanswered"
        | "unauthorized";
    };

const REFUSALS = {
  alreadyAnswered: { message: "This question was already answered", status: httpStatus.conflict },
  blockFinished: { message: "This block is already finished", status: httpStatus.conflict },
  blockNotActive: { message: "Start the block before answering", status: httpStatus.conflict },
  goalNotActive: { message: "This goal is paused or finished", status: httpStatus.conflict },
  invalidItem: {
    message: "This question isn't part of the block",
    status: httpStatus.unprocessableEntity,
  },
  lessonNotFinished: { message: "Finish the lesson first", status: httpStatus.conflict },
  noAnswers: {
    message: "Answer at least one question first",
    status: httpStatus.unprocessableEntity,
  },
  notSkippable: { message: "This stop can't be skipped", status: httpStatus.unprocessableEntity },
  nothingToPractice: {
    message: "There is nothing more to practice today",
    status: httpStatus.unprocessableEntity,
  },
  plusRequired: {
    message: "The learner's plan leaves this to Plus",
    status: httpStatus.paymentRequired,
  },
  questionsNeeded: {
    message: "Its questions aren't written yet: write them, then start it again",
    status: httpStatus.conflict,
  },
  unanswered: {
    message: "A checkpoint needs every question answered, unless a boss's duel is already decided",
    status: httpStatus.unprocessableEntity,
  },
} as const;

export function studySessionError(refusal: StudySessionRefusal) {
  if (refusal.status === "lessonRefused") {
    return usageDecisionError(refusal.refusal);
  }

  if (refusal.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (refusal.status === "notFound") {
    return errors.notFound();
  }

  if (refusal.status === "earlierFirst") {
    return createErrorResponse({
      code: studySessionErrorCodes.earlierFirst,
      details: { reason: refusal.reason },
      message:
        refusal.reason === "lessons"
          ? "Finish the earlier lessons first"
          : "Finish the earlier challenge first",
      status: httpStatus.conflict,
    });
  }

  const { message, status } = REFUSALS[refusal.status];
  return createErrorResponse({ code: studySessionErrorCodes[refusal.status], message, status });
}
