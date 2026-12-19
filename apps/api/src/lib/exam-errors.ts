import { type WritingNeedsChoice } from "@zoonk/core/exams/essays/writing-contract";
import { NextResponse } from "next/server";
import { createErrorResponse, errors, httpStatus } from "./api-errors";
import { withApiImageUrls } from "./file-urls";
import { signUpRequiredError } from "./lesson-player-errors";
import { studySessionErrorCodes } from "./study-session-errors";

const examErrorCodes = {
  invalidMockOption: "INVALID_MOCK_OPTION",
  mockAnswerLocked: "MOCK_ANSWER_LOCKED",
  mockAnswerStale: "MOCK_ANSWER_STALE",
  mockExpired: "MOCK_EXPIRED",
  mockFinished: "MOCK_FINISHED",
  mockNotFinished: "MOCK_NOT_FINISHED",
  mockNotOnBreak: "MOCK_NOT_ON_BREAK",
  mockNotRunning: "MOCK_NOT_RUNNING",
  mockNotSpeaking: "MOCK_NOT_SPEAKING",
  mockPlaysUsed: "MOCK_PLAYS_USED",
  notEnoughQuestions: "NOT_ENOUGH_QUESTIONS",
  notExam: "NOT_AN_EXAM",
  plusRequired: "PLUS_REQUIRED",
  timeUp: "SECTION_TIME_UP",
  tooEarly: "EXAM_NOT_TAKEN_YET",
} as const;

type ExamRefusal = {
  status:
    | "blockFinished"
    | "blockNotActive"
    | "expired"
    | "finished"
    | "goalNotActive"
    | "invalidItem"
    | "invalidOption"
    | "invalidSet"
    | "locked"
    | "noGoal"
    | "notEnoughQuestions"
    | "notExam"
    | "notFinished"
    | "notFound"
    | "notOnBreak"
    | "notRunning"
    | "notSpeaking"
    | "plusRequired"
    | "signUpRequired"
    | "staleAnswer"
    | "timeUp"
    | "tooEarly"
    | "unauthorized"
    | "usedUp";
};

const REFUSALS = {
  blockFinished: {
    code: studySessionErrorCodes.blockFinished,
    message: "This mock's block is already finished",
    status: httpStatus.conflict,
  },
  blockNotActive: {
    code: studySessionErrorCodes.blockNotActive,
    message: "Start the block before sending the essay",
    status: httpStatus.conflict,
  },
  expired: {
    code: examErrorCodes.mockExpired,
    message: "Time ran out while the learner was away: this mock isn't scored, take a new one",
    status: httpStatus.conflict,
  },
  finished: {
    code: examErrorCodes.mockFinished,
    message: "This mock is already finished",
    status: httpStatus.conflict,
  },
  goalNotActive: {
    code: studySessionErrorCodes.goalNotActive,
    message: "Resume the goal to take a mock",
    status: httpStatus.conflict,
  },
  invalidItem: {
    code: studySessionErrorCodes.invalidItem,
    message: "This question isn't in the running section",
    status: httpStatus.unprocessableEntity,
  },
  invalidOption: {
    code: examErrorCodes.invalidMockOption,
    message: "That isn't one of the goal's mocks; list them again",
    status: httpStatus.unprocessableEntity,
  },
  invalidSet: {
    code: studySessionErrorCodes.invalidItem,
    message: "This recording isn't in the running listening section",
    status: httpStatus.unprocessableEntity,
  },
  locked: {
    code: examErrorCodes.mockAnswerLocked,
    message: "This section never goes back to a question left behind",
    status: httpStatus.conflict,
  },
  notEnoughQuestions: {
    code: examErrorCodes.notEnoughQuestions,
    message: "There aren't enough questions for this mock yet",
    status: httpStatus.unprocessableEntity,
  },
  notExam: {
    code: examErrorCodes.notExam,
    message: "This goal isn't an exam",
    status: httpStatus.unprocessableEntity,
  },
  notFinished: {
    code: examErrorCodes.mockNotFinished,
    message: "Hand the mock in first",
    status: httpStatus.conflict,
  },
  notOnBreak: {
    code: examErrorCodes.mockNotOnBreak,
    message: "The mock isn't on a break",
    status: httpStatus.conflict,
  },
  notRunning: {
    code: examErrorCodes.mockNotRunning,
    message: "Start the mock first, or it moved on already",
    status: httpStatus.conflict,
  },
  notSpeaking: {
    code: examErrorCodes.mockNotSpeaking,
    message: "The mock isn't on its speaking section",
    status: httpStatus.conflict,
  },
  plusRequired: {
    code: examErrorCodes.plusRequired,
    message: "Mock exams come with Plus",
    status: httpStatus.paymentRequired,
  },
  staleAnswer: {
    code: examErrorCodes.mockAnswerStale,
    message: "A newer edit to this answer is already saved",
    status: httpStatus.conflict,
  },
  timeUp: {
    code: examErrorCodes.timeUp,
    message: "This section's time ran out",
    status: httpStatus.conflict,
  },
  tooEarly: {
    code: examErrorCodes.tooEarly,
    message: "The exam hasn't happened yet",
    status: httpStatus.conflict,
  },
  usedUp: {
    code: examErrorCodes.mockPlaysUsed,
    message: "This recording has no plays left",
    status: httpStatus.conflict,
  },
} as const;

export function writingExtraLimitErrorFields(returnsOn: string) {
  return {
    code: "USAGE_LIMIT_REACHED",
    details: { returnsOn },
    message: "Today's extra writing allowance is used",
  } as const;
}

export function examError(result: ExamRefusal | WritingNeedsChoice) {
  if (result.status === "needsChoice") {
    return createErrorResponse({
      code: "EXAM_CHOICE_REQUIRED",
      details: { choiceGroups: result.choiceGroups },
      message: "Choose the exam options required for this written test",
      status: httpStatus.conflict,
    });
  }

  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound" || result.status === "noGoal") {
    return errors.notFound();
  }

  if (result.status === "signUpRequired") {
    return signUpRequiredError();
  }

  return createErrorResponse(REFUSALS[result.status]);
}

export function mockOutcomeResponse<TStatus extends string>(
  result:
    | ExamRefusal
    | { mock: unknown; onboardingMissions: unknown; status: TStatus | "notRunning" },
) {
  if (!("mock" in result)) {
    return examError(result);
  }

  if (result.status === "notRunning") {
    return examError({ status: "notRunning" });
  }

  if (!result.mock) {
    return examError({ status: "notFound" });
  }

  return NextResponse.json({
    mock: withApiImageUrls(result.mock),
    onboardingMissions: result.onboardingMissions,
    status: result.status,
  });
}
