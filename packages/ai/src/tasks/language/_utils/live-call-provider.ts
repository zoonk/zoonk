import { APICallError } from "ai";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "../../../_utils/no-ai-spend";
import { directOpenAI } from "../../../direct-providers";
import { LiveCallCreationRefusedError } from "../live-call-creation";
import { LIVE_CONVERSATION_MODEL } from "../live-conversation-models";

const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONTENT_TOO_LARGE = 413;
const UNSUPPORTED_MEDIA_TYPE = 415;
const UNPROCESSABLE_CONTENT = 422;
const TOO_MANY_REQUESTS = 429;

/**
 * Refusals of the request itself. Timeouts, conflicts, server errors and dropped connections stay
 * ambiguous, since a session may exist that we can't name.
 */
const NO_SESSION_STATUSES = new Set<number>([
  BAD_REQUEST,
  UNAUTHORIZED,
  FORBIDDEN,
  NOT_FOUND,
  CONTENT_TOO_LARGE,
  UNSUPPORTED_MEDIA_TYPE,
  UNPROCESSABLE_CONTENT,
  TOO_MANY_REQUESTS,
]);

/** Only OpenAI's own error body counts: a proxy's page or an empty body proves nothing. */
export function toCreationError(error: unknown): unknown {
  if (
    APICallError.isInstance(error) &&
    error.data !== undefined &&
    error.statusCode !== undefined &&
    NO_SESSION_STATUSES.has(error.statusCode)
  ) {
    return new LiveCallCreationRefusedError(error.statusCode, { cause: error });
  }

  return error;
}

/**
 * Not through AI Gateway: it serves GPT-Live only as a browser WebSocket the server can't end or
 * measure, while OpenAI's API lets the server create the WebRTC session and hang it up on time.
 * `api` is explicit because the SDK's catalog sends only the ids it lists (`gpt-live-1`) to the Live
 * API and every other id, such as `gpt-live-1.1`, to the older Realtime API.
 */
export function getLiveCallModel(model: string = LIVE_CONVERSATION_MODEL) {
  return directOpenAI.experimental_realtime(model.replace(/^openai\//u, ""), { api: "live" });
}

function getLiveCallFetch(): typeof fetch {
  if (isTestEnvironment()) {
    return blockTestProviderFetch;
  }

  return isAiSpendDisabled() ? blockAiSpendFetch : fetch;
}

export const liveCallFetch = getLiveCallFetch();
