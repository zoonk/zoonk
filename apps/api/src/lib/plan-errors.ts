import { type GoalRefusal } from "@zoonk/core/goals/create-goals";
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

const OPERATION_MESSAGES = {
  audienceChangeUnavailable: "This plan cannot switch its lesson audience yet.",
  baseChoiceClosed:
    "That prerequisite isn't open to that choice: one whose core the learner studied can only be studied in depth",
  notExam: "Only an exam's plan goes on after its date: other goals study everything without one",
  notLanguage: "Only a language goal's plan has a level it goes up to",
  nothingLeft: "A plan can't skip every area",
  pastDate: "That date has already passed",
  retiredOperation: "This change cannot be applied to the lesson path",
  unknownArea: "That area isn't in this plan",
  unknownOption: "That option isn't one of the exam's choices",
  unknownTool: "That tool isn't in this plan",
} as const;

export function planChangeInvalid({ error }: { error: string }) {
  const entry = Object.entries(OPERATION_MESSAGES).find(([reason]) => reason === error);
  const [reason, message] = entry ?? ["retiredOperation", OPERATION_MESSAGES.retiredOperation];

  return createErrorResponse({
    code: planErrorCodes.planChangeInvalid,
    details: { reason },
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
