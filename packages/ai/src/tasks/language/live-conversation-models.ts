import { GEMINI_LIVE_MODEL } from "./gemini-live/gemini-live-model";
import { GPT_LIVE_MODEL } from "./gpt-live/gpt-live-model";

/**
 * The models a live call tries, in order: the first is the default, and the next one takes a call it
 * can't start. Swap them to change the default, for the apps already installed too: our server picks
 * the model, and web, Apple and Android speak both. Another version of a model is one line in its
 * own folder; another provider also needs a `LiveCallProvider` in core and a wire in each app.
 *
 * Compared on 22 Dec 2026, Gemini Live 1 against GPT-Live 1.1 (`speech_eagerness: "low"`):
 * - 35 recordings of real people repeated right, twice: 62 of 70 against 43, most of the gap on
 *   accented English (1.1 at the default eagerness).
 * - 1 s pauses inside a spoken line talked over: 1 of 52 against 18 of 70 (20 of 47 at the default).
 * - First words: 1.63 s p50 against 1.30 s.
 * - A minute: $0.026 in a 2-minute call and $0.036 in a 6-minute one against $0.058. Each Gemini
 *   reply bills the whole call again, so the two meet near 14 minutes.
 */
export const LIVE_CONVERSATION_MODELS = [GEMINI_LIVE_MODEL, GPT_LIVE_MODEL] as const;

export type LiveConversationModel = (typeof LIVE_CONVERSATION_MODELS)[number];

export const LIVE_CONVERSATION_MODEL = LIVE_CONVERSATION_MODELS[0];
