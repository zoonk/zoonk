import { type LiveCallScript } from "@zoonk/core/live-calls/live-call-script-contract";

export type LiveCallTiming = LiveCallScript["timing"];
export type WrapUp = LiveCallScript["wrapUp"];

/**
 * `goodbye`: the learner and the character already said goodbye, so no cue goes out. `left`: the
 * server says the character is done with the call.
 */
export type CallEndingReason = "done" | "goodbye" | "left" | "quiet" | "time";

export type CallHangUpReason = CallEndingReason | "hardStop";

export type CallEndingCommand =
  | { cue: "checkIn" | "goodbye" | "opening"; type: "cue" }
  | { type: "lastReply" }
  | { text: string; type: "say" }
  /** The character answers once it hears the learner stop, so this ends an answer with no end. */
  | { type: "stopListening" }
  | { reason: CallHangUpReason; type: "hangUp" };

type GoodbyeCue = { sentAt: number; tries: number };

/** The learner's answers, each with the character's next words, timed on this call. */
type Rounds = { count: number; totalMs: number };

export type CallEndingState = {
  activityAt: number;
  armedAt: number | null;
  askedLastReply: boolean;
  characterSpeaking: boolean;
  checkedIn: boolean;
  ended: boolean;
  goodbye: GoodbyeCue | null;
  /** The model was told: the character's next words are its goodbye. */
  goodbyeNext: boolean;
  greeted: boolean;
  hardStopAt: number;
  /** The character's turn is on: thinking or speaking. */
  inTurn: boolean;
  /** What a character that leaves is told to say, instead of the goodbye's own cue. */
  lastWords: string | null;
  learnerAt: number | null;
  learnerSpeaking: boolean;
  listening: boolean;
  quietFrom: number;
  reason: CallEndingReason | null;
  rounds: Rounds;
  saidGoodbye: boolean;
  spokeOutLoud: boolean;
  talkEndsAt: number;
  timing: LiveCallTiming;
  turnEndedAt: number;
  typingAt: number | null;
  /** The last words either side said, heard or typed. */
  wordsAt: number;
  wrapUp: WrapUp;
};
