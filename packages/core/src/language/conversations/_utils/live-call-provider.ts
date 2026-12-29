import { type listenToGptLiveSession } from "@zoonk/ai/tasks/language/gpt-live/gpt-live-sideband";
import { type ConversationTurn, type LiveCallProtocol } from "../conversation-contract";

export type LiveCallClosing = "alreadyEnded" | "ended" | "held" | "hungUp";

export type StartingLiveCall = {
  instructions: string;
  opening: string;
  pace: "conversation" | "exam";
  sdp: string;
  /** The attempt's time is up, or the learner's: another provider may be waiting for its turn. */
  signal: AbortSignal;
  targetLanguage: string;
  targetRegion: string | null;
  turns: readonly ConversationTurn[];
  /** Whose spend a start that fails is. */
  usage: Pick<LiveCallUsage, "analytics" | "runId">;
};

type LiveCallUsage = {
  analytics?: { contentScope: "personal"; distinctId: string };
  costMicros: number;
  runId: string;
  seconds: number;
};

/** Each step holds only while nothing ended the call and it's still this provider's to start. */
type LiveCallStart = {
  /** Keeps the session's name before anyone can be on it. */
  save: (sessionId: string) => Promise<boolean>;
  /** The app is about to get its answer. `startedAt` is when the provider's bill started. */
  goLive: (sessionId: string, startedAt: Date) => Promise<boolean>;
};

/** One company's live model. Everything that differs between them on our server is in here. */
export type LiveCallProvider = {
  /**
   * `hungUp`: someone was on it until now. `alreadyEnded`: nobody has been for a while. `held`: an
   * app still is, and only that app can end the call. Rejects without proof.
   */
  close: (sessionId: string) => Promise<LiveCallClosing>;
  delegates: boolean;
  getCostMicros: (seconds: number) => number;
  isAvailable: () => boolean;
  /**
   * Hears a call from the provider itself, whatever its app says of it, until it's over. Null where
   * a call takes one connection, which is its app's, so our server never knows what was said.
   */
  listen: typeof listenToGptLiveSession | null;
  /**
   * Where `close` cuts off whoever is on the call: whether someone may be, without touching it. Null
   * where only the app can end a call, so `close` says it.
   */
  isOn: ((sessionId: string) => Promise<boolean>) | null;
  model: string;
  /**
   * Answers the app's offer, or null once the call is unwanted. What it spent on a start that never
   * went live, it records itself: the learner isn't charged for one.
   */
  open: (
    call: StartingLiveCall,
    start: LiveCallStart,
  ) => Promise<{ sdp: string; sessionId: string } | null>;
  /** What the app speaks on the call's data channel. */
  protocol: LiveCallProtocol;
  recordUsage: (usage: LiveCallUsage) => Promise<void>;
};
