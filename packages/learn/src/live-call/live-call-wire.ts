import { type LiveCallProtocol } from "@zoonk/core/live-calls/live-call-setup-contract";
import { createGeminiLiveWire } from "./gemini-live-wire";
import { createGptLiveWire } from "./gpt-live-wire";
import { withGoodbye } from "./gpt-realtime-goodbye";
import { createGptRealtimeWire } from "./gpt-realtime-wire";

export type LiveCallSpeaker = "character" | "learner";

/** What a call hears, whichever model is on it: the same on web, Apple and Android. */
export type LiveCallEvent =
  | { type: "connected" }
  /** The character's turn, until it finished what it had to say. */
  | { type: "turnStarted" }
  | { type: "turnEnded" }
  /**
   * Some words of one stretch of speech, `id`. `order` is higher for speech that started later, since
   * both models can send the learner's words after the character's answer began.
   */
  | { id: string; order: number; speaker: LiveCallSpeaker; text: string; type: "words" }
  /** The model has the `lastReply` note: what the character says next is its goodbye. */
  | { type: "lastReplyNext" }
  /**
   * GPT Realtime only. The person's line, whole, with the character already answering it, and what
   * one of its answers said, once it's written.
   */
  | { text: string; type: "answered" }
  /** `goesOn`: the rest of the line before it, which the character had barely started to answer. */
  | { goesOn: boolean; text: string; type: "lineOver" }
  | { type: "closed" };

/** What the call hears, and what the model gets. */
export type WireStep = { events: LiveCallEvent[]; replies: string[] };

/**
 * Everything one model's data channel needs, so nothing else in the call depends on which model is
 * on. A pure function of its messages and the clock (`at`), tested on the same timelines on the
 * three platforms.
 */
export type LiveCallWire = {
  /**
   * Has the character say something now, whatever the learner does. Several messages for a model that
   * needs them, and none while one still has to wait for its turn. `isForLastLine` words are gone once
   * the person talks again, where a model answers that by itself.
   */
  say: (text: string, options?: { isForLastLine: boolean }) => string | string[];
  /** What the learner typed, which the character answers aloud. */
  reply: (text: string) => WireStep;
  /**
   * Makes the character's answer to the learner's next words its last. The note is held until it can
   * only reach that answer: one sent as the character speaks has it ask, then answer itself.
   */
  lastReply: (text: string) => WireStep;
  /** An exam's timed instruction, which the examiner acts on in its own words. */
  instruct: (text: string) => string | string[];
  read: (message: string, at: number) => WireStep;
  tick: (at: number) => WireStep;
};

const WIRES: Record<LiveCallProtocol, () => LiveCallWire> = {
  "gemini-live": createGeminiLiveWire,
  "gpt-live": createGptLiveWire,
  "gpt-realtime": () => withGoodbye(createGptRealtimeWire()),
};

/** Our server says which model answered the call. */
export function createLiveCallWire(protocol: LiveCallProtocol): LiveCallWire {
  return WIRES[protocol]();
}
