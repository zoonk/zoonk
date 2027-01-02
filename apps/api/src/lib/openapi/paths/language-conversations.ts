import {
  languageConversationCompletionInputSchema,
  languageConversationObjectiveCheckInputSchema,
  languageConversationObjectiveCheckSchema,
  languageConversationSetupSchema,
  languageConversationStartInputSchema,
  languageConversationViewSchema,
} from "@zoonk/core/language/conversations/conversation-contract";
import {
  gptLiveConnectInputSchema,
  gptLiveEndResponseSchema,
  gptLiveSdpInputSchema,
  gptLiveSdpResponseSchema,
  gptLiveSetupSchema,
} from "@zoonk/core/language/conversations/gpt-live/gpt-live-contract";
import {
  liveCallSdpInputSchema,
  liveCallSdpResponseSchema,
} from "@zoonk/core/live-calls/live-call-setup-contract";
import { studySessionErrorCodes } from "../../study-session-errors";
import { contentWritingResponse } from "../schemas/content-writing";
import {
  callCompletionResponseSchema,
  languageConversationConnectionPathParamsSchema,
  languageConversationCreatedSchema,
  languageConversationPathParamsSchema,
} from "../schemas/language";
import {
  authenticatedResourceErrors,
  conflictResponse,
  errorResponse,
  jsonBody,
  jsonResponse,
  paymentRequiredResponse,
  tooManyRequestsResponse,
  unprocessableEntityResponse,
} from "../schemas/responses";
import { callPagePaths } from "./call-page";

/** They go together with the clients that need them (`gpt-live-model.ts`). */
const STORE_APPS_ONLY =
  "Only for the first store apps (v2.13.0), which can't speak to Gemini Live: every newer client uses `calls`.";

const readErrors = { ...authenticatedResourceErrors, "422": unprocessableEntityResponse };

const callUnavailableResponse = errorResponse(
  "Calls are paused (CALLS_PAUSED) or the deadline run or provider creation failed (CALL_RETRYABLE; retry after Retry-After). No usable SDP is returned.",
);

const connectionConflictResponse = errorResponse(
  "The call ended or its originating connection was replaced (CONVERSATION_ENDED; current connection is unaffected), another call is in progress, perhaps on another device (CALL_IN_PROGRESS with its conversationId and connectionId; the app on it ends it), a connection is still ending or its review is in progress (PREVIOUS_CONNECTION_CLOSING; retry after Retry-After), or this reservation expired/already redeemed (CONNECTION_EXPIRED / CONNECTION_USED).",
);

export const languageConversationPaths = {
  ...callPagePaths,
  "/language-conversations": {
    post: {
      description:
        "Creates a practice call from a saved unit or private situation, opens a checkpoint or reuses a waiting speaking mock or exam card. A missing scenario returns 202 without starting a call. A previewId identifies the unit scenario the learner saw. An outdated preview returns 404. Call time is reserved at connection. A checkpoint starts its own study block. Exam tasks, checkpoints, scheduled practice and longer practice calls require Plus.",
      operationId: "startLanguageConversation",
      requestBody: jsonBody(languageConversationStartInputSchema),
      responses: {
        "201": jsonResponse(languageConversationCreatedSchema, "The new conversation"),
        "202": contentWritingResponse("A run is writing the call; nothing started yet"),
        "402": errorResponse("The call requires Plus (PLUS_REQUIRED)."),
        "409": errorResponse(
          `A checkpoint block is finished (${studySessionErrorCodes.blockFinished}).`,
        ),
        "429": tooManyRequestsResponse,
        "503": {
          ...callUnavailableResponse,
          description:
            "Practice calls, exam speaking tasks and IELTS/TOEFL speaking mocks are refused before they're written when calls are paused. Error code: CALLS_PAUSED.",
        },
        ...readErrors,
      },
      summary: "Start a live conversation",
    },
  },
  "/language-conversations/{conversationId}": {
    get: {
      description:
        "A live conversation: the character, the hints and any exam parts; after the call, the result with the feedback. The voice model's instructions stay on the server, which sends them when it creates the session.",
      operationId: "getLanguageConversation",
      requestParams: { path: languageConversationPathParamsSchema },
      responses: {
        "200": jsonResponse(languageConversationViewSchema, "The conversation"),
        ...readErrors,
      },
      summary: "Get a live conversation",
    },
  },
  "/language-conversations/{conversationId}/calls": {
    post: {
      description:
        "Reserves one live-call connection after fresh authorization and Plus checks. Holds the learner's call time and its cost, and starts the run that settles the call after deadlineAt (the reservation plus the talk time held and a short wrap-up for the goodbye, which never counts against the learner's call time) before returning. No provider session or credential is created here. POST the app's SDP offer to sessionUrl within a minute; the server owns the model, instructions and voice. `talkSeconds` is the talk time left when the server answered: start ending the call that long after the answer arrives, with the cues and timing in `script`. `seconds` is when the app must hang up, counted the same way: the provider lets only the app on a call end it, and a call still held keeps counting and blocks the next one. Whatever the learner's earlier calls left open is settled first. One call of the same conversation may still be held, as the provider does for most of a minute after a drop, so calling back never waits; a call held in another conversation answers CALL_IN_PROGRESS. A call starts at its full length while any of the learner's call time today and this month, their daily AI budget and their monthly call budget is left; all of it counts, so the next call is refused once one is used up. Connecting again a call that already connected keeps what's left of its talk time (`continuesCall`), each connection with its own wrap-up, even when no call time or budget is left; once that talk time is over, a checkpoint has ended and other calls start over under the limits. The daily connection cap also applies.",
      operationId: "connectConversationCall",
      requestParams: { path: languageConversationPathParamsSchema },
      responses: {
        "201": jsonResponse(languageConversationSetupSchema, "How to connect"),
        "402": errorResponse(
          "The checkpoint call, exam speaking task or practice length past the free plan's requires Plus, including after lapse. Error code: PLUS_REQUIRED. No reservation or provider session is created.",
        ),
        "409": errorResponse(
          `The call ended or its checkpoint block is finished (${studySessionErrorCodes.blockFinished}). CALL_IN_PROGRESS names the conversation of the call still held; PREVIOUS_CONNECTION_CLOSING asks for a retry once the previous connections ended.`,
        ),
        "429": errorResponse(
          "Call time or dollar budget is exhausted (CONVERSATION_LIMIT_REACHED with details.period), or the day's connections are used (CONNECTION_LIMIT_REACHED with details.period day).",
        ),
        "503": callUnavailableResponse,
        ...readErrors,
      },
      summary: "Reserve a live conversation connection",
    },
  },
  "/language-conversations/{conversationId}/calls/{connectionId}/end": {
    post: {
      description:
        "Settles the owned connection once its app has left the call: the learner keeps only the time it ran. The app closes its peer first, which is what lets the provider end the call; it sends the provider nothing. It answers at once even when the provider hasn't confirmed the end, which the next call or the deadline run then settles. No feedback or reward is written here. Repeating it is safe.",
      operationId: "endConversationCall",
      requestParams: { path: languageConversationConnectionPathParamsSchema },
      responses: { "204": { description: "The call is over for its learner" }, ...readErrors },
      summary: "End a live conversation connection",
    },
  },
  "/language-conversations/{conversationId}/calls/{connectionId}/sdp": {
    post: {
      description:
        "Redeems the owned reservation once, within a minute of reserving it, for a server-created WebRTC session with a live voice model. The server picks the model and tries the next one with the same offer when the first can't start the call, so the answer can take 25 s; `protocol` says which one took it, and any call can get either. Rechecks Plus and that calls aren't paused. A reservation past its minute, or one a newer start ended, returns CONNECTION_EXPIRED. The server owns the session's configuration; `turns`, the call so far, is read only when the connection continues the call. An offer without the lines of a WebRTC audio offer is refused (400) before any provider work. When no model can start it (CALL_RETRYABLE), the reservation ends: reserve again. A start that's no longer wanted (the call was ended, replaced or completed meanwhile) gets no answer. Apply the returned SDP answer to the peer. The SDP offer needs an `events` data channel. The call's events come on it with `gpt-live`, and with `gemini-live` on the channel the provider then opens with the same label: listen to both, and send on the latest. Audio uses WebRTC media tracks, and disabling the track mutes the learner. No provider key or token is returned.",
      operationId: "answerConversationCall",
      requestBody: jsonBody(liveCallSdpInputSchema),
      requestParams: { path: languageConversationConnectionPathParamsSchema },
      responses: {
        "201": jsonResponse(liveCallSdpResponseSchema, "The WebRTC SDP answer"),
        "402": paymentRequiredResponse,
        "409": connectionConflictResponse,
        "503": callUnavailableResponse,
        ...readErrors,
      },
      summary: "Exchange a live conversation SDP offer",
    },
  },
  "/language-conversations/{conversationId}/completions": {
    post: {
      description:
        "Requires the originating connectionId. A durable run claims the call's review, so it takes no new connections, settles that connection, then finishes the call with its transcript and time spoken. Feedback is kept before settlement so a retry never grades it again. A failed review still completes the call with null feedback. A run that fails anyway returns CALL_RETRYABLE (503): send the same completion again. The response also says what the call did to the day's missions (`missionMoment`, null when it completed none). Repeating it returns the same result. Completion from a superseded connection returns CONVERSATION_ENDED and cannot end the current connection or write feedback.",
      operationId: "completeLanguageConversation",
      requestBody: jsonBody(languageConversationCompletionInputSchema),
      requestParams: { path: languageConversationPathParamsSchema },
      responses: {
        "200": jsonResponse(callCompletionResponseSchema, "The finished conversation"),
        "409": connectionConflictResponse,
        "503": callUnavailableResponse,
        ...readErrors,
      },
      summary: "Finish a live conversation",
    },
  },
  "/language-conversations/{conversationId}/connections": {
    post: {
      description: `As connectConversationCall, on GPT-Live. ${STORE_APPS_ONLY} \`takeover\` ends the learner's GPT-Live call in another conversation first.`,
      operationId: "connectLanguageConversation",
      requestBody: { ...jsonBody(gptLiveConnectInputSchema), required: false },
      requestParams: { path: languageConversationPathParamsSchema },
      responses: {
        "201": jsonResponse(gptLiveSetupSchema, "How to connect"),
        "402": paymentRequiredResponse,
        "409": connectionConflictResponse,
        "429": tooManyRequestsResponse,
        "503": callUnavailableResponse,
        ...readErrors,
      },
      summary: "Reserve a GPT-Live connection",
    },
  },
  "/language-conversations/{conversationId}/connections/{connectionId}/end": {
    post: {
      description: `As endConversationCall, on GPT-Live, which the server hangs up. ${STORE_APPS_ONLY}`,
      operationId: "endLanguageConversationConnection",
      requestParams: { path: languageConversationConnectionPathParamsSchema },
      responses: {
        "200": jsonResponse(gptLiveEndResponseSchema, "The connection is over"),
        "409": connectionConflictResponse,
        ...readErrors,
      },
      summary: "End a GPT-Live connection",
    },
  },
  "/language-conversations/{conversationId}/connections/{connectionId}/sdp": {
    post: {
      description: `As answerConversationCall, on GPT-Live. ${STORE_APPS_ONLY}`,
      operationId: "redeemLanguageConversationSdp",
      requestBody: jsonBody(gptLiveSdpInputSchema),
      requestParams: { path: languageConversationConnectionPathParamsSchema },
      responses: {
        "201": jsonResponse(gptLiveSdpResponseSchema, "The WebRTC SDP answer"),
        "402": paymentRequiredResponse,
        "409": connectionConflictResponse,
        "503": callUnavailableResponse,
        ...readErrors,
      },
      summary: "Exchange a GPT-Live SDP offer",
    },
  },
  "/language-conversations/{conversationId}/objective-checks": {
    post: {
      description:
        "Checks the latest exchange for a mutual goodbye on a live connection. Speaking mocks also return the parts achieved. Exam tasks skip the check. Each request takes the transcript so far. Repeated turns and requests beyond the call budget do not run another check.",
      operationId: "checkLanguageConversationObjectives",
      requestBody: jsonBody(languageConversationObjectiveCheckInputSchema),
      requestParams: { path: languageConversationPathParamsSchema },
      responses: {
        "200": jsonResponse(
          languageConversationObjectiveCheckSchema,
          "Mutual goodbye and any speaking test progress",
        ),
        "409": conflictResponse,
        ...readErrors,
      },
      summary: "Check for a goodbye or speaking test progress",
    },
  },
};
