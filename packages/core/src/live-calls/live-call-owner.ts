import { type LiveCallPurpose } from "@zoonk/ai/tasks/live-calls/live-call-purpose";
import { type LiveCallConnection, type TransactionClient } from "@zoonk/db";
import { type EntitlementViewer } from "../entitlements/_utils/entitlement-viewer";
import { type ClaimSubject } from "../entitlements/_utils/find-sponsor";
import { type ConversationTurn } from "./conversation-turn-contract";
import { type LiveCallScript } from "./live-call-script-contract";

/** What the character is, whichever provider plays it. */
export type LiveCallBrief = {
  instructions: string;
  /** What the character is asked to say first. */
  opening: string;
  /** `longTurns`: the person may stop to think for seconds inside one answer. */
  pace: "conversation" | "longTurns";
  /** Whose voice it is, where the provider has more than one for a language. */
  speaker?: "man" | "woman";
  /** What the character speaks, and the country whose accent it has. */
  spoken: { language: string; region: string | null };
};

/** A call that counts only for what our server heard of it, such as a skill's test. */
type HeardOnly = {
  /** Whether it can start or go on now. */
  canTalk: (input: { now: Date; transaction: TransactionClient }) => Promise<boolean>;
  /** Its talk so far, as our server heard it: the app's own word for it isn't taken. */
  getTurns: () => readonly ConversationTurn[];
  /** Starts its talk time again, or null when none is left. `connected` are its calls that connected. */
  takeTime: (input: {
    connected: LiveCallConnection[];
    now: Date;
    transaction: TransactionClient;
  }) => Promise<{ reconnect: boolean; seconds: number } | null>;
};

/** The owner's row as one read found it. */
export type OwnedCall<Refusal = never> = {
  /** `ends`: once its talk time is over the call can't be made again. */
  afterItsTime: "ends" | "startsOver";
  /** The last thing before the call takes time and money; a refusal stops it. */
  beforeStart: () => Promise<Refusal | null>;
  getScript: (input: { continuesCall: boolean }) => Promise<LiveCallScript>;
  /** Only a provider our server can hear takes it, and only where something hears it. */
  heardOnly?: HeardOnly;
  /** False once it's over, being reviewed or can't be built. */
  isOpen: boolean;
  /** The whole call's talk time. */
  minutes: number;
  /**
   * What the owner already set aside for all of it, and settles by itself. The call then takes nothing
   * from the person's own allowance. Null ids: Zoonk pays.
   */
  money?: { holdId: string | null; payerId: string | null };
  /** Runs under the learner's lock, so what it reads is what the provider is told. */
  prepareBrief: (input: {
    now: Date;
    transaction: TransactionClient;
  }) => Promise<(input: { continuesCall: boolean; delegates: boolean }) => LiveCallBrief>;
  /** Whether this person may start it now. */
  refuse: (viewer: EntitlementViewer) => { status: "plusRequired" } | null;
  /** What it's for, which decides who pays. */
  subject: ClaimSubject;
};

/**
 * What a live call belongs to, already bound to the person on it. The engine holds the call's time
 * and money, connects, reconnects and ends it, and asks its owner everything else.
 */
export type LiveCallOwner<Refusal = never> = {
  /** Null when this person has no such call. */
  load: (db: TransactionClient) => Promise<OwnedCall<Refusal> | null>;
  id: string;
  /** The call went live, in the write that says so. A call that reconnects says it again. */
  onLive: (input: {
    liveModel: string;
    startedAt: Date;
    transaction: TransactionClient;
  }) => Promise<void>;
  purpose: LiveCallPurpose;
};
