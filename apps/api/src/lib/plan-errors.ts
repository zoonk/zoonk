import { type GoalRefusal } from "@zoonk/core/goals/create-goals";
import { type UnfundedMove } from "@zoonk/core/plans/plan-error-contract";
import { formatDuration } from "@zoonk/utils/duration";
import { type z } from "zod";
import { createErrorResponse, httpStatus, slowDownError } from "./api-errors";
import { signUpRequiredError } from "./lesson-player-errors";

export const planErrorCodes = {
  goalLimitReached: "GOAL_LIMIT_REACHED",
  goalReferenceNotFound: "GOAL_REFERENCE_NOT_FOUND",
  planChangeConflict: "PLAN_CHANGE_CONFLICT",
  planChangeInvalid: "PLAN_CHANGE_INVALID",
  planLinkTitleRequired: "PLAN_LINK_TITLE_REQUIRED",
  targetDateOutOfRange: "TARGET_DATE_OUT_OF_RANGE",
  targetRegionNotOffered: "TARGET_REGION_NOT_OFFERED",
} as const;

export function dayTooShort({ goals, minutes }: { goals: number; minutes: number }) {
  return createErrorResponse({
    code: "DAY_TOO_SHORT",
    details: { goals, minutes },
    message: `The goals typed together need at least ${minutes} minutes a day`,
    status: httpStatus.unprocessableEntity,
  });
}

const OPERATION_MESSAGES = {
  audienceChangeUnavailable: "This plan cannot switch its lesson audience yet.",
  badMove: "A weekly challenge can move to a later day within a week",
  baseChoiceClosed:
    "That prerequisite isn't open to that choice: one whose core the learner studied can only be studied in depth",
  extraUnavailable: "The requested optional study is no longer available for this plan.",
  mockCollision: "That day already has a weekly challenge or mock exam. Pick another day.",
  moveBeforeNextMonday:
    "Pick a day on or after next Monday to move a weekly challenge or mock exam.",
  noStudyDays: "A plan needs at least one study day",
  notExam: "Only an exam's plan goes on after its date: other goals study everything without one",
  notLanguage: "Only a language goal's plan has a level it goes up to",
  nothingLeft: "A plan can't skip every area",
  pastDate: "That date has already passed",
  retiredOperation: "This change cannot be applied to the lesson path",
  unfundedMove: "Not enough study time before that day for this mock exam. Pick a later day.",
  unknownArea: "That area isn't in this plan",
  unknownOption: "That option isn't one of the exam's choices",
  unknownTool: "That tool isn't in this plan",
} as const;

export function planChangeInvalid({
  error,
  unfundedMove,
}: {
  error: keyof typeof OPERATION_MESSAGES;
  unfundedMove?: UnfundedMove;
}) {
  const duration = unfundedMove
    ? formatDuration({ locale: "en", totalSeconds: unfundedMove.minutes * 60 })
    : null;

  const message =
    error === "unfundedMove" && unfundedMove
      ? `Not enough study time before ${unfundedMove.date} for this ${duration} mock exam. Pick a later day.`
      : OPERATION_MESSAGES[error];

  return createErrorResponse({
    code: planErrorCodes.planChangeInvalid,
    details: { reason: error, ...(unfundedMove && { unfundedMove }) },
    message,
    status: httpStatus.unprocessableEntity,
  });
}

export function targetDateOutOfRange(error: z.ZodError) {
  const [first] = error.issues;

  return createErrorResponse({
    code: planErrorCodes.targetDateOutOfRange,
    details: error.issues.map((issue) => ({
      message: issue.message,
      path: issue.path,
      ...(issue.code === "custom" ? issue.params : {}),
    })),
    message: first?.message ?? "That date is outside the supported planning range",
    status: httpStatus.unprocessableEntity,
  });
}

export function targetRegionNotOffered() {
  return createErrorResponse({
    code: planErrorCodes.targetRegionNotOffered,
    message: "That country isn't one of this goal's language's countries",
    status: httpStatus.unprocessableEntity,
  });
}

export function planChangeConflict(
  message = "This change was already answered, or the plan changed since",
) {
  return createErrorResponse({
    code: planErrorCodes.planChangeConflict,
    message,
    status: httpStatus.conflict,
  });
}

export function planChangedWhileSaving() {
  return planChangeConflict(
    "The plan changed while this was saved, so nothing changed. Send it again.",
  );
}

export function goalRefusedError(decision: GoalRefusal["decision"]) {
  if (decision.status === "signUpRequired") {
    return signUpRequiredError();
  }

  if (decision.status === "slowDown") {
    return slowDownError({
      details: decision,
      message: "Too many new goals at once",
      retryAfterSeconds: decision.retryAfterSeconds,
    });
  }

  return createErrorResponse({
    code: planErrorCodes.goalLimitReached,
    details: decision.limit,
    message: "Your plan doesn't include another goal right now",
    status: httpStatus.tooManyRequests,
  });
}
