import "server-only";
import { GEMINI_LIVE_MODEL } from "@zoonk/ai/tasks/language/gemini-live/gemini-live-model";
import { GPT_LIVE_MODEL } from "@zoonk/ai/tasks/language/gpt-live/gpt-live-model";
import {
  LIVE_CONVERSATION_MODELS,
  type LiveConversationModel,
} from "@zoonk/ai/tasks/language/live-conversation-models";
import { type LiveCallConnection } from "@zoonk/db";
import { geminiLive } from "./gemini-live-provider";
import { gptLive } from "./gpt-live-provider";
import { type LiveCallProvider } from "./live-call-provider";

const PROVIDERS: Record<LiveConversationModel, LiveCallProvider> = {
  [GEMINI_LIVE_MODEL]: geminiLive,
  [GPT_LIVE_MODEL]: gptLive,
};

/** What a call tries, in the order `LIVE_CONVERSATION_MODELS` says. */
export const LIVE_CALL_PROVIDERS: readonly LiveCallProvider[] = LIVE_CONVERSATION_MODELS.map(
  (model) => PROVIDERS[model],
);

/** The ones a skill's test calls: a pass is public, so its talk is graded from what our server heard. */
export function heardProviders(providers: readonly LiveCallProvider[]): LiveCallProvider[] {
  return providers.filter(({ listen }) => listen !== null);
}

export function areTestCallsAvailable(): boolean {
  return heardProviders(LIVE_CALL_PROVIDERS).some((provider) => provider.isAvailable());
}

/** Calls pause only once no provider can take one. */
export function areLiveCallsAvailable(): boolean {
  return LIVE_CALL_PROVIDERS.some((provider) => provider.isAvailable());
}

/** By maker, so a call keeps its provider when its model's version moves on; null is an older row. */
export function getLiveCallProvider(model: string | null): LiveCallProvider {
  return model?.startsWith("google/") ? geminiLive : gptLive;
}

/** Only GPT-Live lets the server end a call an app is on. */
export function canServerHangUp({ liveModel }: Pick<LiveCallConnection, "liveModel">): boolean {
  return getLiveCallProvider(liveModel).isOn !== null;
}
