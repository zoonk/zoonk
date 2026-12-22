import { type SpeechSample } from "./speech-activity";

/**
 * How long the learner has spoken, from their own microphone. A stretch of sound counts once words
 * come back for it, within seconds, so a noisy room adds nothing.
 */
const WORDS_COME_WITHIN_MS = 5000;

export type SpokenTime = { from: number | null; heardMs: number; spokenMs: number; until: number };

export const NO_SPOKEN_TIME: SpokenTime = { from: null, heardMs: 0, spokenMs: 0, until: 0 };

export function hearSample(time: SpokenTime, { at, speaking, voiced }: SpeechSample): SpokenTime {
  if (voiced && time.from === null) {
    const wasNoise = at - time.until > WORDS_COME_WITHIN_MS;
    return { ...time, from: at, heardMs: wasNoise ? 0 : time.heardMs, until: at };
  }

  if (voiced) {
    return { ...time, until: at };
  }

  return speaking || time.from === null
    ? time
    : { ...time, from: null, heardMs: time.heardMs + time.until - time.from };
}

export function countHeardWords(time: SpokenTime): SpokenTime {
  const current = time.from === null ? 0 : time.until - time.from;

  return {
    ...time,
    from: time.from === null ? null : time.until,
    heardMs: 0,
    spokenMs: time.spokenMs + time.heardMs + current,
  };
}
