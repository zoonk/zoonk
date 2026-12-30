import { type GoalRefusal } from "@zoonk/core/goals/create-goals";
import { type PathEditRefusal } from "@zoonk/core/plans/path/edit-path";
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

type PlanChangeRefusal = PathEditRefusal | "unknownOption";

const OPERATION_MESSAGES = {
  audienceChangeUnavailable: "This plan cannot switch its lesson audience yet.",
  badMockDay: "The exam has no paper for that day",
  baseChoiceClosed:
    "That prerequisite isn't open to that choice: one whose core the learner studied can only be studied in depth",
  extraUnavailable: "That extra skill isn't one this plan offers",
  notExam: "Only an exam's plan goes on after its date: other goals study everything without one",
  notLanguage: "Only a language goal's plan has a level it goes up to",
  nothingLeft: "A plan can't skip every area",
  pastDate: "That date has already passed",
  plusRequired: "Mock exams need Plus",
  retiredOperation: "This change cannot be applied to the lesson path",
  tooCloseToExam: "That day is too close to the exam for a mock exam",
  tooManyMocks: "This plan already has as many mock exams waiting as it can hold",
  unknownArea: "That area isn't in this plan",
  unknownChapter: "That chapter isn't in this plan",
  unknownOption: "That option isn't one of the exam's choices",
} as const satisfies Record<PlanChangeRefusal, string>;

export function planChangeInvalid({ error }: { error: PlanChangeRefusal }) {
  return createErrorResponse({
    code: planErrorCodes.planChangeInvalid,
    details: { reason: error },
    message: OPERATION_MESSAGES[error],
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
