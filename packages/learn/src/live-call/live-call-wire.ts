import { type LiveCallProtocol } from "@zoonk/core/live-calls/live-call-setup-contract";
import { createGeminiLiveWire } from "./gemini-live-wire";
import { createGptLiveWire } from "./gpt-live-wire";
import { createGptRealtimeWire } from "./gpt-realtime-wire";

export type LiveCallSpeaker = "character" | "learner";

/** What a call hears, whichever model is on it: the same on web, Apple and Android. */
export type LiveCallEvent =
  | { type: "connected" }
  /** The character's turn, until it finished what it had to say. */
  | { type: "turnStarted" }
  | { type: "turnEnded" }
  /**
   * Some words of one stretch of speech, `id`. `startMs` places them on the call's timeline when a
   * model can send one side's words after the other's answer; null when they come in order.
   */
  | { id: string; speaker: LiveCallSpeaker; startMs: number | null; text: string; type: "words" }
  /**
   * GPT Realtime only. The person's line, whole, with the character already answering it, and what
   * one of its answers said, once it's written.
   */
  | { text: string; type: "answered" }
  /** `goesOn`: the rest of the line before it, which the character had barely started to answer. */
  | { goesOn: boolean; text: string; type: "lineOver" }
  | { type: "closed" };

/** What the call hears, and what the model gets back without the call knowing. */
export type WireStep = { events: LiveCallEvent[]; replies: string[] };

/**
 * Everything one model's data channel needs, so nothing else in the call depends on which model is
 * on. A pure function of its messages and the clock (`at`), tested on the same timelines on the
 * three platforms.
 */
export type LiveCallWire = {
  /**
   * Has the character say something now: a cue, or its answer to a typed reply. Several messages for
   * a model that needs them, and none while one still has to wait for its turn. `isForLastLine` words
   * are gone once the person talks again, where a model answers that by itself.
   */
  say: (text: string, options?: { isForLastLine: boolean }) => string | string[];
  /** An exam's timed instruction, which the examiner acts on in its own words. */
  instruct: (text: string) => string | string[];
  read: (message: string, at: number) => WireStep;
  tick: (at: number) => WireStep;
};

const WIRES: Record<LiveCallProtocol, () => LiveCallWire> = {
  "gemini-live": createGeminiLiveWire,
  "gpt-live": createGptLiveWire,
  "gpt-realtime": createGptRealtimeWire,
};

/** Our server says which model answered the call. */
export function createLiveCallWire(protocol: LiveCallProtocol): LiveCallWire {
  return WIRES[protocol]();
}
