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
import { type LiveCallProvider } from "./live-call-provider";

const PROVIDERS: Record<LiveConversationModel, LiveCallProvider> = {
  [GEMINI_LIVE_MODEL]: geminiLive,
  [GPT_LIVE_MODEL]: gptLive,
};

/** What a call tries, in the order `LIVE_CONVERSATION_MODELS` says. */
const LANGUAGE_PROVIDERS: readonly LiveCallProvider[] = LIVE_CONVERSATION_MODELS.map(
  (model) => PROVIDERS[model],
);

/** Only GPT-Live keeps to what our rules decide, so with it down there's the chat. */
const PRACTICE_PROVIDERS: readonly LiveCallProvider[] = [gptLive];

export function getProvidersFor(purpose: LiveCallPurpose): readonly LiveCallProvider[] {
  return purpose === "practice" ? PRACTICE_PROVIDERS : LANGUAGE_PROVIDERS;
}

/** The ones a skill's test calls: a pass is public, so its talk is graded from what our server heard. */
export function heardProviders(providers: readonly LiveCallProvider[]): LiveCallProvider[] {
  return providers.filter(({ listen }) => listen !== null);
}

export function areTestCallsAvailable(): boolean {
  return heardProviders(LANGUAGE_PROVIDERS).some((provider) => provider.isAvailable());
}

/** Calls pause only once no provider can take one. */
export function areLiveCallsAvailable(): boolean {
  return LANGUAGE_PROVIDERS.some((provider) => provider.isAvailable());
}

/** By maker, so a call keeps its provider when its model's version moves on; null is an older row. */
export function getLiveCallProvider(model: string | null): LiveCallProvider {
  return model?.startsWith("google/") ? geminiLive : gptLive;
}

/** Google lets only the app end a call it's on. */
export function canServerHangUp({ liveModel }: Pick<LiveCallConnection, "liveModel">): boolean {
  return getLiveCallProvider(liveModel).isOn !== null;
}
