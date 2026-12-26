import { type LiveCallCheck } from "@zoonk/core/live-calls/live-call-check-contract";

/** `allMet`: nothing is left to do on the call. */
export type ExchangeCheck = LiveCallCheck & { allMet?: boolean };

/** What the call's ending hears: the same events on web, Apple and Android. */
export type CallEndingEvent =
  /** The character's turn: thinking, then speaking, until it finished what it had to say. */
  | { at: number; type: "turnStarted" }
  | { at: number; type: "turnEnded" }
  | { at: number; type: "characterSpoke" }
  /** The model knows that what the character says next is its last. */
  | { at: number; type: "lastReplyNext" }
  /** The learner's own words came back as a transcript: they spoke, a moment before. */
  | { at: number; type: "learnerHeard" }
  /** A microphone sample: `speaking` already holds the platform's hangover. */
  | { at: number; speaking: boolean; type: "speech" }
  | { at: number; type: "typing" }
  | { at: number; type: "sent" }
  /** The server's check of an exchange, for the transcript as it was at `snapshotAt`. */
  | (ExchangeCheck & { at: number; snapshotAt: number; type: "checked" })
  | { at: number; type: "tick" };
