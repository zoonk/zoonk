import "server-only";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gemini-live/gemini-live-model";
import { GPT_LIVE_MODEL } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-model";
import { type LiveCallPurpose } from "@zoonk/ai/tasks/live-calls/live-call-purpose";
import {
  LIVE_CONVERSATION_MODELS,
  type LiveConversationModel,
} from "@zoonk/ai/tasks/live-calls/live-conversation-models";
import { type LiveCallConnection } from "@zoonk/db";
import { geminiLive } from "./gemini-live-provider";
import { gptLive } from "./gpt-live-provider";
import { gptRealtime } from "./gpt-realtime-provider";
import { type LiveCallProvider } from "./live-call-provider";

const PROVIDERS: Record<LiveConversationModel, LiveCallProvider> = {
  [GEMINI_LIVE_MODEL]: geminiLive,
  [GPT_LIVE_MODEL]: gptLive,
};

/** What a call tries, in the order `LIVE_CONVERSATION_MODELS` says. */
export const LIVE_CALL_PROVIDERS: readonly LiveCallProvider[] = LIVE_CONVERSATION_MODELS.map(
  (model) => PROVIDERS[model],
);

/** Only one voice does what practice asks of it, so with it down there's the chat. */
const PRACTICE_PROVIDERS: readonly LiveCallProvider[] = [gptRealtime];

export function getProvidersFor(purpose: LiveCallPurpose): readonly LiveCallProvider[] {
  return purpose === "practice" ? PRACTICE_PROVIDERS : LIVE_CALL_PROVIDERS;
}

/** Calls pause only once no provider can take one. */
export function areLiveCallsAvailable(): boolean {
  return LIVE_CALL_PROVIDERS.some((provider) => provider.isAvailable());
}

/** By maker, so a call keeps its provider when its model's version moves on; null is an older row. */
export function getLiveCallProvider(model: string | null): LiveCallProvider {
  if (model?.startsWith("google/")) {
    return geminiLive;
  }

  return model?.startsWith("openai/gpt-realtime") ? gptRealtime : gptLive;
}

/** Google lets only the app end a call it's on. */
export function canServerHangUp({ liveModel }: Pick<LiveCallConnection, "liveModel">): boolean {
  return getLiveCallProvider(liveModel).isOn !== null;
}
