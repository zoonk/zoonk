import { type CallEndingEvent } from "./live-call-ending-event";
import { type LiveCallScript } from "./live-call-script";

/**
 * How a live call ends, as one pure function of the clock and what happened. Google lets only the
 * app end a call, so the app decides when the character's next answer is its goodbye and when it
 * hangs up. The same rules and test timelines run on Apple and Android.
 */

export type LiveCallTiming = LiveCallScript["timing"];
type WrapUp = LiveCallScript["wrapUp"];

/** `goodbye`: the learner and the character already said goodbye, so no cue goes out. */
type CallEndingReason = "done" | "goodbye" | "quiet" | "time";

export type CallHangUpReason = CallEndingReason | "hardStop";

export type CallEndingCommand =
  | { cue: "checkIn" | "goodbye" | "opening"; type: "cue" }
  | { type: "lastReply" }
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

/** Past this, one more question would leave no time for its answer and the goodbye. */
function getWrapUpAt({ rounds, talkEndsAt, turnEndedAt, wrapUp }: CallEndingState, at: number) {
  if (wrapUp.roundMs === null) {
    return talkEndsAt;
  }

  const measuredMs = rounds.count > 0 ? rounds.totalMs / rounds.count : at - turnEndedAt;
  return talkEndsAt - Math.max(wrapUp.roundMs, measuredMs) - wrapUp.goodbyeMs;
}

/** The goodbye still fits before the hard stop, and nothing the learner does holds it anymore. */
function isLastCall(state: CallEndingState, at: number) {
  return at >= state.hardStopAt - 2 * state.wrapUp.goodbyeMs;
}

/** The character's last question still gets its answer, for as long as there's talk time. */
function gaveUpAnswer(state: CallEndingState, at: number) {
  const { learnerAt, reason, talkEndsAt, timing, turnEndedAt } = state;
  const hasTime = reason === "time" && at < talkEndsAt;

  if (reason === "quiet" || (!hasTime && isOnlyNoise(state, at))) {
    return true;
  }

  const waitMs = hasTime ? timing.checkInMs : timing.answerWaitMs;
  return at - Math.max(turnEndedAt, learnerAt ?? 0) >= waitMs;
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

/** The learner's next words get the goodbye as their answer; this is for a learner who stays quiet. */
function isGoodbyeDue(state: CallEndingState, at: number) {
  const { goodbye, timing } = state;

  if (!goodbye && !state.inTurn && isLastCall(state, at)) {
    return true;
  }

  if (!canSendCue(state, at)) {
    return false;
  }

  if (!goodbye) {
    return gaveUpAnswer(state, at);
  }

  const unanswered = at - Math.max(goodbye.sentAt, state.activityAt) >= timing.goodbyeRetryMs;
  return goodbye.tries < GOODBYE_TRIES && unanswered;
}

/**
 * The learner finished, and the character is about to answer. Measured on Gemini Live: a note sent
 * by now can reach it as it answers, so it asks its question, then answers that itself.
 */
function awaitsReply(state: CallEndingState) {
  const { characterSpeaking, learnerAt, learnerSpeaking, turnEndedAt, typingAt } = state;
  const answered = (learnerAt ?? 0) > turnEndedAt;
  return answered && !learnerSpeaking && typingAt === null && !characterSpeaking;
}

function stepLastReply(state: CallEndingState): Step {
  return !state.reason || state.saidGoodbye || state.askedLastReply || awaitsReply(state)
    ? { commands: [], state }
    : { commands: [{ type: "lastReply" }], state: { ...state, askedLastReply: true } };
}

function stepGoodbye(state: CallEndingState, at: number): Step {
  if (!state.reason || state.saidGoodbye || !isGoodbyeDue(state, at)) {
    return { commands: [], state };
  }

  return {
    commands: [{ cue: "goodbye", type: "cue" }],
    state: {
      ...state,
      goodbye: { sentAt: at, tries: (state.goodbye?.tries ?? 0) + 1 },
      goodbyeNext: true,
    },
  };
}

function stepListening(state: CallEndingState, at: number): Step {
  return isLastCall(state, at) && state.listening && state.learnerSpeaking && !state.saidGoodbye
    ? { commands: [{ type: "stopListening" }], state: { ...state, listening: false } }
    : { commands: [], state };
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

function hangUp(state: CallEndingState, reason: CallHangUpReason): Step {
  return { commands: [{ reason, type: "hangUp" }], state: { ...state, ended: true } };
}

function evaluate(state: CallEndingState, at: number): Step {
  if (at >= state.hardStopAt) {
    return hangUp(state, "hardStop");
  }

  const silence = stepSilence(at >= getWrapUpAt(state, at) ? arm(state, "time", at) : state, at);
  const lastReply = stepLastReply(silence.state);
  const goodbye = stepGoodbye(lastReply.state, at);
  const listening = stepListening(goodbye.state, at);

  const commands = [silence, lastReply, goodbye, listening].flatMap((step) => step.commands);
  const next = listening.state;

  if (next.saidGoodbye && next.reason && isGoodbyeOver(next, at)) {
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
    learnerAt: at,
    quietFrom: Math.max(state.quietFrom, at),
  };
}

function isSayingGoodbye(state: CallEndingState) {
  return state.goodbyeNext && state.characterSpeaking;
}

function endTurn(state: CallEndingState, at: number): CallEndingState {
  const { learnerAt, rounds, turnEndedAt } = state;
  const answered = learnerAt !== null && learnerAt > turnEndedAt;

  return {
    ...state,
    activityAt: at,
    characterSpeaking: false,
    inTurn: false,
    // The character's answer to its own check-in doesn't restart the stretch it checks in on.
    quietFrom: state.checkedIn ? state.quietFrom : at,
    rounds: answered
      ? { count: rounds.count + 1, totalMs: rounds.totalMs + at - turnEndedAt }
      : rounds,
    saidGoodbye: state.saidGoodbye || isSayingGoodbye(state),
    turnEndedAt: at,
  };
}

function check(state: CallEndingState, event: Extract<CallEndingEvent, { type: "checked" }>): Step {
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
    return { ...markLearner(state, at), learnerSpeaking: true, spokeOutLoud: true };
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
    case "lastReplyNext":
      // What it was saying before it knew isn't the goodbye.
      return { ...state, characterSpeaking: false, goodbyeNext: true };
    case "turnEnded":
      return endTurn(state, at);
    case "speech":
      return hearSpeech(state, at, event.speaking);
    case "learnerHeard":
      return { ...markLearner(state, at), spokeOutLoud: true, wordsAt: at };
    case "typing":
      return { ...markLearner(state, at), typingAt: at, wordsAt: at };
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
  wrapUp,
}: {
  at: number;
  hardStopAt: number;
  talkEndsAt: number;
  timing: LiveCallTiming;
  wrapUp: WrapUp;
}): Step {
  return {
    commands: [{ cue: "opening", type: "cue" }],
    state: {
      activityAt: at,
      armedAt: null,
      askedLastReply: false,
      characterSpeaking: false,
      checkedIn: false,
      ended: false,
      goodbye: null,
      goodbyeNext: false,
      greeted: false,
      hardStopAt,
      // The opening went out, so the first turn is the character's.
      inTurn: true,
      learnerAt: null,
      learnerSpeaking: false,
      listening: true,
      quietFrom: at,
      reason: null,
      rounds: { count: 0, totalMs: 0 },
      saidGoodbye: false,
      spokeOutLoud: false,
      talkEndsAt,
      timing,
      turnEndedAt: at,
      typingAt: null,
      wordsAt: at,
      wrapUp,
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
    // The screen promises the goodbye only once the next answer gets it.
    reason: state.askedLastReply || state.saidGoodbye ? state.reason : null,
    sayingGoodbye: state.saidGoodbye || isSayingGoodbye(state),
    spokeOutLoud: state.spokeOutLoud,
  };
}

export type CallEndingView = ReturnType<typeof getCallEndingView>;
