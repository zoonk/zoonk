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
};

type LiveCallUsage = {
  analytics?: { contentScope: "personal"; distinctId: string };
  costMicros: number;
  runId: string;
  seconds: number;
};

/** One company's live model. Everything that differs between them on our server is in here. */
export type LiveCallProvider = {
  /** Its clock starts as the session is asked for, so a start that fails can cost too. */
  billsFromCreation: boolean;
  /**
   * `hungUp`: someone was on it until now. `alreadyEnded`: nobody has been for a while. `held`: an
   * app still is, and only that app can end the call. Rejects without proof.
   */
  close: (sessionId: string) => Promise<LiveCallClosing>;
  delegates: boolean;
  getCostMicros: (seconds: number) => number;
  isAvailable: () => boolean;
  /**
   * Where `close` cuts off whoever is on the call: whether someone may be, without touching it. Null
   * where only the app can end a call, so `close` says it.
   */
  isOn: ((sessionId: string) => Promise<boolean>) | null;
  model: string;
  /** Answers the app's offer. `save` keeps the session's name, and says no once the call is unwanted. */
  open: (
    call: StartingLiveCall,
    save: (sessionId: string) => Promise<boolean>,
  ) => Promise<{ sdp: string; sessionId: string } | null>;
  /** What the app speaks on the call's data channel. */
  protocol: LiveCallProtocol;
  recordUsage: (usage: LiveCallUsage) => Promise<void>;
};
