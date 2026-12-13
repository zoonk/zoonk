import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "../../../_utils/no-ai-spend";
import { directOpenAI } from "../../../direct-providers";
import { LIVE_CONVERSATION_MODEL } from "../live-conversation-models";

export function isLiveCallAvailable(): boolean {
  return (
    (isTestEnvironment() || !isAiSpendDisabled()) && Boolean(process.env.OPENAI_API_KEY?.trim())
  );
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
