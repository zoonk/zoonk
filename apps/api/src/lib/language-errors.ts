import { type UsageDecision, isRefusedUsage } from "@zoonk/core/entitlements/contract";
import { type ConnectLanguageConversationResult } from "@zoonk/core/language/conversations/connect-language-conversation";
import { type endLanguageConversationConnection } from "@zoonk/core/language/conversations/end-language-conversation-connection";
import { type redeemLiveCallSdp } from "@zoonk/core/language/conversations/redeem-live-call-sdp";
import { type StartLanguageConversationResult } from "@zoonk/core/language/conversations/start-language-conversation";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import {
  createErrorResponse,
  errors,
  httpStatus,
  quietServerError,
  serverErrorCausedBy,
  slowDownError,
} from "./api-errors";
import { signUpRequiredError, usageDecisionError } from "./lesson-player-errors";
import { studySessionError } from "./study-session-errors";

type RefusedConversation =
  | Exclude<ConnectLanguageConversationResult, { status: "ready" }>
  | Exclude<Awaited<ReturnType<typeof redeemLiveCallSdp>>, { status: "ready" }>
  | Exclude<Awaited<ReturnType<typeof endLanguageConversationConnection>>, { status: "closed" }>
  | Exclude<StartLanguageConversationResult, { status: "preparing" | "ready" }>;

const CALL_LIMIT_MESSAGES = {
  day: "No more call time on your plan today",
  rolling30Days: "No more call time on your plan this month",
  total: "Calls need a free account",
} as const;

export function conversationRefusalError(
  result: RefusedConversation,
  notFoundMessage = "Conversation not found",
) {
  if (result.status === "callInProgress") {
    return createErrorResponse({
      code: "CALL_IN_PROGRESS",
      details: { connectionId: result.connectionId, conversationId: result.conversationId },
      message: "End your current call before starting another",
      status: httpStatus.conflict,
    });
  }

  if (result.status === "connectionLimitReached") {
    return createErrorResponse({
      code: "CONNECTION_LIMIT_REACHED",
      details: { period: result.period },
      message: "This call has reached its connection limit",
      status: httpStatus.tooManyRequests,
    });
  }

  if ("limit" in result) {
    if (
      result.limit.period === "rolling30Days" &&
      result.limit.resource !== "callSeconds" &&
      result.limit.resource !== "aiSpend"
    ) {
      return usageDecisionError({ limit: result.limit, status: "limitReached" });
    }

    return createErrorResponse({
      code: "CONVERSATION_LIMIT_REACHED",
      details: result.limit,
      message: CALL_LIMIT_MESSAGES[result.limit.period],
      status: httpStatus.tooManyRequests,
    });
  }

  if ("retryAfterSeconds" in result) {
    return slowDownError({
      details: result,
      message: "Too many conversations at once",
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }

  if (result.status === "signUpRequired") {
    return signUpRequiredError();
  }

  if (
    result.status === "blockFinished" ||
    result.status === "lessonRefused" ||
    result.status === "questionsNeeded"
  ) {
    return studySessionError(result);
  }

  return serverErrorCausedBy(
    languageError(result.status, notFoundMessage),
    "error" in result ? result.error : undefined,
  );
}

export function invalidAudioError() {
  return createErrorResponse({
    code: "INVALID_AUDIO",
    message: "Send a WebM, MP4 or M4A recording up to 2 MB and a minute long",
    status: httpStatus.badRequest,
  });
}

export function notLanguageError() {
  return createErrorResponse({
    code: "NOT_LANGUAGE",
    message: "This isn't a language goal or unit",
    status: httpStatus.unprocessableEntity,
  });
}

function conversationEndedError() {
  return createErrorResponse({
    code: "CONVERSATION_ENDED",
    message: "That conversation ended. Start a new one.",
    status: httpStatus.conflict,
  });
}

function plusRequiredError() {
  return createErrorResponse({
    code: "PLUS_REQUIRED",
    message: "This call comes with Plus",
    status: httpStatus.paymentRequired,
  });
}

type LanguageRefusal =
  | "callsPaused"
  | "connectionExpired"
  | "connectionUsed"
  | "conversationEnded"
  | "invalid"
  | "noGoal"
  | "notFound"
  | "notLanguage"
  | "plusRequired"
  | "previousConnectionClosing"
  | "retryable"
  | "takenOver"
  | "unauthorized";

export function languageError(status: LanguageRefusal, notFoundMessage = "Resource not found") {
  switch (status) {
    case "takenOver":
      return createErrorResponse({
        code: "CALL_TAKEN_OVER",
        message: "This call was ended when another call started.",
        status: httpStatus.conflict,
      });
    case "callsPaused":
      return quietServerError(
        createErrorResponse({
          code: "CALLS_PAUSED",
          message: "Calls are paused. Try again later.",
          status: 503,
        }),
      );
    case "retryable": {
      const response = createErrorResponse({
        code: "CALL_RETRYABLE",
        message: "The call could not connect. Try again.",
        status: 503,
      });

      response.headers.set("Retry-After", "5");
      return response;
    }
    case "previousConnectionClosing": {
      const response = createErrorResponse({
        code: "PREVIOUS_CONNECTION_CLOSING",
        message: "Your previous call is still closing. Try again shortly.",
        status: httpStatus.conflict,
      });

      response.headers.set("Retry-After", "5");
      return response;
    }
    case "connectionExpired":
      return createErrorResponse({
        code: "CONNECTION_EXPIRED",
        message: "This connection reservation expired. Reserve the call again.",
        status: httpStatus.conflict,
      });
    case "connectionUsed":
      return createErrorResponse({
        code: "CONNECTION_USED",
        message: "This connection reservation was already redeemed.",
        status: httpStatus.conflict,
      });
    case "unauthorized":
      return errors.unauthorized();
    case "notLanguage":
      return notLanguageError();
    case "conversationEnded":
      return conversationEndedError();
    case "plusRequired":
      return plusRequiredError();
    case "invalid":
      return errors.unprocessableEntity("This request can't be applied here");
    case "noGoal":
    case "notFound":
      return errors.notFound(notFoundMessage);
    default:
      return status satisfies never;
  }
}

type SpokenAnswerRefusal =
  | { status: "invalidAudio" | "missedStart" | "noSpeech" | "notFound" | "unauthorized" }
  | { retryAfterSeconds: number; status: "slowDown" }
  | Exclude<UsageDecision, { status: "allowed" }>;

export function spokenAnswerRefusalError(
  result: SpokenAnswerRefusal,
  messages: { noSpeech: string; notFound: string },
) {
  if (result.status === "unauthorized") {
    return errors.unauthorized();
  }

  if (result.status === "notFound") {
    return errors.notFound(messages.notFound);
  }

  if (result.status === "invalidAudio") {
    return invalidAudioError();
  }

  if (result.status === "slowDown") {
    return slowDownError({
      details: result,
      message: "Too many answers at once",
      retryAfterSeconds: result.retryAfterSeconds,
    });
  }

  if (isRefusedUsage(result)) {
    return usageDecisionError(result);
  }

  if (result.status === "noSpeech") {
    return createErrorResponse({
      code: LESSON_PLAYER_ERROR_CODES.noSpeech,
      message: messages.noSpeech,
      status: httpStatus.unprocessableEntity,
    });
  }

  return createErrorResponse({
    code: LESSON_PLAYER_ERROR_CODES.missedStart,
    message: "We may have missed the start. Say it again.",
    status: httpStatus.unprocessableEntity,
  });
}
