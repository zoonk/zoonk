import { type LiveCallScript } from "@zoonk/core/live-calls/live-call-script-contract";
import { type CallEndingEvent } from "./live-call-ending-event";

/**
 * How a live call ends, as one pure function of the clock and what happened. Google lets only the
 * app end a call, and every text it's sent is answered aloud, so the app decides when the character
 * says goodbye and when it hangs up. The same rules and test timelines run on Apple and Android, but
 * for `left`, which none of their calls has.
 */

export type LiveCallTiming = LiveCallScript["timing"];

/**
 * `goodbye`: the learner and the character already said goodbye, so no cue goes out. `left`: the
 * server says the character is done with the call.
 */
type CallEndingReason = "done" | "goodbye" | "left" | "quiet" | "time";

export type CallHangUpReason = CallEndingReason | "hardStop";

export type CallEndingCommand =
  | { cue: "checkIn" | "goodbye" | "opening"; type: "cue" }
  | { text: string; type: "say" }
  | { reason: CallHangUpReason; type: "hangUp" };

/** `answered`: the learner spoke after it went out, so the character's next words may be for them. */
type GoodbyeCue = { answered: boolean; sentAt: number; tries: number };

export type CallEndingState = {
  activityAt: number;
  armedAt: number | null;
  characterSpeaking: boolean;
  checkedIn: boolean;
  ended: boolean;
  goodbye: GoodbyeCue | null;
  greeted: boolean;
  hardStopAt: number;
  /** The character's turn is on: thinking or speaking. */
  inTurn: boolean;
  /** What a character that leaves is told to say, instead of the goodbye's own cue. */
  lastWords: string | null;
  learnerAt: number | null;
  learnerSpeaking: boolean;
  quietFrom: number;
  reason: CallEndingReason | null;
  saidGoodbye: boolean;
  spokeOutLoud: boolean;
  talkEndsAt: number;
  timing: LiveCallTiming;
  turnEndedAt: number;
  typingAt: number | null;
  /** The last words either side said, heard or typed. */
  wordsAt: number;
};

type Step = { commands: CallEndingCommand[]; state: CallEndingState };

const GOODBYE_TRIES = 2;

/** A cue sent over anyone's words gets lost in the answer to them, so it waits for the floor. */
export function canSendCue(state: CallEndingState, at: number): boolean {
  const typing = state.typingAt !== null && at - state.typingAt < state.timing.characterQuietMs;
  return !state.inTurn && !typing && !isLearnerSpeaking(state, at);
}

/** A noisy room sounds like speech that never ends, so once the call is ending it can't hold it. */
function isOnlyNoise(state: CallEndingState, at: number) {
  return (
    state.armedAt !== null &&
    at - Math.max(state.armedAt, state.wordsAt) >= 2 * state.timing.answerWaitMs
  );
}

function isLearnerSpeaking(state: CallEndingState, at: number) {
  return state.learnerSpeaking && !isOnlyNoise(state, at);
}

/**
 * The learner gets to answer the character's last words, and to be answered. The check of that
 * exchange gets a moment too: when both just said goodbye, the cue would make it twice.
 */
function hadLastWord(state: CallEndingState, at: number) {
  const { armedAt, learnerAt, timing, turnEndedAt } = state;

  if (state.reason === "quiet" || state.reason === "left" || isOnlyNoise(state, at)) {
    return true;
  }

  const answeredSince =
    armedAt !== null && learnerAt !== null && learnerAt >= armedAt && turnEndedAt > learnerAt;

  const quietSince = Math.max(turnEndedAt, learnerAt ?? 0);
  return at - quietSince >= (answeredSince ? timing.goodbyeQuietMs : timing.answerWaitMs);
}

function arm(state: CallEndingState, reason: CallEndingReason, at: number): CallEndingState {
  return state.reason
    ? state
    : { ...state, armedAt: at, reason, saidGoodbye: reason === "goodbye" };
}

function quietFor(state: CallEndingState, at: number) {
  return state.learnerSpeaking || state.inTurn ? 0 : at - state.quietFrom;
}

function stepSilence(state: CallEndingState, at: number): Step {
  const quiet = quietFor(state, at);

  if (state.reason) {
    return { commands: [], state };
  }

  if (quiet >= state.timing.quietGoodbyeMs) {
    return { commands: [], state: arm(state, "quiet", at) };
  }

  if (quiet >= state.timing.checkInMs && !state.checkedIn) {
    return { commands: [{ cue: "checkIn", type: "cue" }], state: { ...state, checkedIn: true } };
  }

  return { commands: [], state };
}

/**
 * Measured: a goodbye that met the learner's words was answered as part of them and never said, so
 * it goes once more, as does one nothing followed.
 */
function isGoodbyeDue(state: CallEndingState, at: number) {
  const { goodbye, timing } = state;

  if (!canSendCue(state, at)) {
    return false;
  }

  if (!goodbye) {
    return hadLastWord(state, at);
  }

  const unanswered = at - Math.max(goodbye.sentAt, state.activityAt) >= timing.goodbyeRetryMs;
  const swallowed = goodbye.answered && state.turnEndedAt > goodbye.sentAt;
  return goodbye.tries < GOODBYE_TRIES && (unanswered || swallowed);
}

function stepGoodbye(state: CallEndingState, at: number): Step {
  if (!state.reason || state.saidGoodbye || !isGoodbyeDue(state, at)) {
    return { commands: [], state };
  }

  return {
    commands: [
      state.lastWords === null
        ? { cue: "goodbye", type: "cue" }
        : { text: state.lastWords, type: "say" },
    ],
    state: {
      ...state,
      goodbye: { answered: false, sentAt: at, tries: (state.goodbye?.tries ?? 0) + 1 },
    },
  };
}

/**
 * Words come back only once a sentence is over, so sound holds the call long enough for a long
 * answer to the goodbye, and a noisy room no longer than that.
 */
function isGoodbyeOver(state: CallEndingState, at: number) {
  const { answerWaitMs, goodbyeQuietMs } = state.timing;
  const quiet = at - state.activityAt >= goodbyeQuietMs || at - state.wordsAt >= 2 * answerWaitMs;
  return quiet && !state.inTurn;
}

/**
 * Whoever leaves doesn't wait for an answer, only for their own last words to be heard, and leaves
 * without them once the last try at them said nothing.
 */
function hasLeft(state: CallEndingState, at: number) {
  const { goodbye, saidGoodbye, timing, turnEndedAt } = state;
  const heard = saidGoodbye && at - turnEndedAt >= timing.characterQuietMs;

  const unsaid = goodbye?.tries === GOODBYE_TRIES && at - goodbye.sentAt >= timing.goodbyeRetryMs;

  return !state.inTurn && (heard || unsaid);
}

function isOver(state: CallEndingState, at: number) {
  return state.reason === "left"
    ? hasLeft(state, at)
    : state.saidGoodbye && isGoodbyeOver(state, at);
}

function hangUp(state: CallEndingState, reason: CallHangUpReason): Step {
  return { commands: [{ reason, type: "hangUp" }], state: { ...state, ended: true } };
}

function evaluate(state: CallEndingState, at: number): Step {
  if (at >= state.hardStopAt) {
    return hangUp(state, "hardStop");
  }

  const silence = stepSilence(at >= state.talkEndsAt ? arm(state, "time", at) : state, at);
  const goodbye = stepGoodbye(silence.state, at);
  const commands = [...silence.commands, ...goodbye.commands];
  const next = goodbye.state;

  if (next.reason && isOver(next, at)) {
    const ended = hangUp(next, next.reason);
    return { commands: [...commands, ...ended.commands], state: ended.state };
  }

  return { commands, state: next };
}

function markLearner(state: CallEndingState, at: number): CallEndingState {
  return {
    ...state,
    activityAt: at,
    checkedIn: false,
    goodbye: state.goodbye && { ...state.goodbye, answered: true },
    learnerAt: at,
    quietFrom: Math.max(state.quietFrom, at),
  };
}

function endTurn(state: CallEndingState, at: number): CallEndingState {
  const { goodbye } = state;

  const said =
    goodbye !== null &&
    state.characterSpeaking &&
    (!goodbye.answered || goodbye.tries === GOODBYE_TRIES);

  return {
    ...state,
    activityAt: at,
    characterSpeaking: false,
    inTurn: false,
    // The character's answer to its own check-in doesn't restart the stretch it checks in on.
    quietFrom: state.checkedIn ? state.quietFrom : at,
    saidGoodbye: state.saidGoodbye || said,
    turnEndedAt: at,
  };
}

/** Leaving takes over any ending whose goodbye hasn't gone out: nothing said since can stop it. */
function leave(state: CallEndingState, lastWords: string | null, at: number): CallEndingState {
  if (state.goodbye || state.saidGoodbye) {
    return state;
  }

  return { ...state, armedAt: at, lastWords, reason: "left", saidGoodbye: lastWords === null };
}

function check(state: CallEndingState, event: Extract<CallEndingEvent, { type: "checked" }>): Step {
  if (event.left) {
    return { commands: [], state: leave(state, event.left.lastWords, event.at) };
  }

  const learnerMovedOn = state.learnerAt !== null && state.learnerAt > event.snapshotAt;
  const saidGoodbye = event.goodbye && !learnerMovedOn;

  // Both already said goodbye before the cue went out: the cue would make the character say it again.
  if (state.reason) {
    const said = saidGoodbye && !state.goodbye;
    return { commands: [], state: said ? { ...state, saidGoodbye: true } : state };
  }

  if (saidGoodbye) {
    return { commands: [], state: arm(state, "goodbye", event.at) };
  }

  return { commands: [], state: event.allMet ? arm(state, "done", event.at) : state };
}

function hearSpeech(state: CallEndingState, at: number, speaking: boolean): CallEndingState {
  if (speaking) {
    // Sound alone isn't an answer to the goodbye: only words are.
    return {
      ...markLearner(state, at),
      goodbye: state.goodbye,
      learnerSpeaking: true,
      spokeOutLoud: true,
    };
  }

  // The microphone's quiet starts as its hangover ends, the same moment on every platform.
  const quietFrom = state.learnerSpeaking ? Math.max(state.quietFrom, at) : state.quietFrom;
  return { ...state, learnerSpeaking: false, quietFrom };
}

function reduce(
  state: CallEndingState,
  event: Exclude<CallEndingEvent, { type: "checked" }>,
): CallEndingState {
  const { at } = event;

  switch (event.type) {
    case "turnStarted":
      return { ...state, activityAt: at, inTurn: true };
    case "characterSpoke":
      return { ...state, activityAt: at, characterSpeaking: true, greeted: true, wordsAt: at };
    case "turnEnded":
      return endTurn(state, at);
    case "speech":
      return hearSpeech(state, at, event.speaking);
    case "learnerHeard":
      return { ...markLearner(state, at), spokeOutLoud: true, wordsAt: at };
    case "typing":
      return { ...markLearner(state, at), goodbye: state.goodbye, typingAt: at, wordsAt: at };
    case "sent":
      return { ...markLearner(state, at), typingAt: null, wordsAt: at };
    case "tick":
      return state;
    default:
      return event satisfies never;
  }
}

export function startCallEnding({
  at,
  hardStopAt,
  talkEndsAt,
  timing,
}: {
  at: number;
  hardStopAt: number;
  talkEndsAt: number;
  timing: LiveCallTiming;
}): Step {
  return {
    commands: [{ cue: "opening", type: "cue" }],
    state: {
      activityAt: at,
      armedAt: null,
      characterSpeaking: false,
      checkedIn: false,
      ended: false,
      goodbye: null,
      greeted: false,
      hardStopAt,
      // The opening went out, so the first turn is the character's.
      inTurn: true,
      lastWords: null,
      learnerAt: null,
      learnerSpeaking: false,
      quietFrom: at,
      reason: null,
      saidGoodbye: false,
      spokeOutLoud: false,
      talkEndsAt,
      timing,
      turnEndedAt: at,
      typingAt: null,
      wordsAt: at,
    },
  };
}

export function stepCallEnding(state: CallEndingState, event: CallEndingEvent): Step {
  if (state.ended) {
    return { commands: [], state };
  }

  const applied =
    event.type === "checked" ? check(state, event) : { commands: [], state: reduce(state, event) };

  return evaluate(applied.state, event.at);
}

export function getCallEndingView(state: CallEndingState, at: number) {
  return {
    characterSpeaking: state.characterSpeaking,
    greeted: state.greeted,
    learnerSpeaking: state.learnerSpeaking,
    quietHint: quietFor(state, at) >= state.timing.quietHintMs,
    reason: state.reason,
    saidGoodbye: state.saidGoodbye,
    spokeOutLoud: state.spokeOutLoud,
  };
}

export type CallEndingView = ReturnType<typeof getCallEndingView>;
