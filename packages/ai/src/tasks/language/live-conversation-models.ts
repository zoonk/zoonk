import { GEMINI_LIVE_MODEL } from "./gemini-live/gemini-live-model";
import { GPT_LIVE_MODEL } from "./gpt-live/gpt-live-model";

/**
 * The models a live call tries, in order: the first is the default, and the next one takes a call it
 * can't start. Swap them to change the default, for the apps already installed too: our server picks
 * the model, and web, Apple and Android speak both. Another version of a model is one line in its
 * own folder; another provider also needs a `LiveCallProvider` in core and a wire in each app.
 *
 * On 22 Dec 2026 (the `live-conversation` eval), Gemini Live 1 heard accented English better and
 * talked over far fewer pauses than GPT-Live 1.1, for less in calls under about 14 minutes.
 */
export const LIVE_CONVERSATION_MODELS = [GEMINI_LIVE_MODEL, GPT_LIVE_MODEL] as const;

export type LiveConversationModel = (typeof LIVE_CONVERSATION_MODELS)[number];

export const LIVE_CONVERSATION_MODEL = LIVE_CONVERSATION_MODELS[0];
