const SECONDS_PER_MINUTE = 60;

/**
 * Gemini Live bills the whole call again with every reply, so a call costs more a minute the longer
 * it runs. Fitted to calls of 2 and 6 minutes (22 Dec 2026), rounded up.
 */
const GEMINI_SECOND_COST_MICROS = 400;
const GEMINI_SECOND_SQUARED_COST_MICROS = 0.7;

/** GPT-Live bills by the second, and at least this much of a session. */
const GPT_MINUTE_COST_MICROS = 50_000;
const GPT_LEAST_BILLED_SECONDS = 15;

/**
 * GPT Realtime bills by the token. Measured (24 Dec 2026) on calls of one and two minutes: $0.10 a
 * minute of both sides talking, hearing included, rounded up.
 */
const GPT_REALTIME_MINUTE_COST_MICROS = 105_000;

const CALL_CHECKS_COST_MICROS = 10_000;

/** Connection overhead reserves money without reducing the learner's allowed talk time. */
const LIVE_CALL_OVERHEAD_SECONDS = 15;

/**
 * After the talk time, so the character can say goodbye once the learner has had their last word.
 * Held in the deadline and the reserved money, never in the learner's call minutes.
 */
export const LIVE_CALL_WRAP_UP_SECONDS = 45;
export const LIVE_CALL_ATTEMPTS_PER_DAY = 30;
export const LIVE_CALL_CONNECT_WINDOW_SECONDS = 60;

export function getGeminiLiveCostMicros(seconds: number): number {
  return (
    CALL_CHECKS_COST_MICROS +
    Math.ceil(
      seconds * GEMINI_SECOND_COST_MICROS + seconds ** 2 * GEMINI_SECOND_SQUARED_COST_MICROS,
    )
  );
}

export function getGptLiveCostMicros(seconds: number): number {
  return (
    CALL_CHECKS_COST_MICROS +
    Math.ceil(
      (Math.max(GPT_LEAST_BILLED_SECONDS, seconds) * GPT_MINUTE_COST_MICROS) / SECONDS_PER_MINUTE,
    )
  );
}

export function getGptRealtimeCostMicros(seconds: number): number {
  return Math.ceil((seconds * GPT_REALTIME_MINUTE_COST_MICROS) / SECONDS_PER_MINUTE);
}

/**
 * What a call holding these talk seconds reserves, with its overhead and its wrap-up: enough for
 * either model, since the one that takes the call is known only once it's connected.
 */
export function getLiveCallReservationMicros(talkSeconds: number): number {
  const seconds = talkSeconds + LIVE_CALL_WRAP_UP_SECONDS + LIVE_CALL_OVERHEAD_SECONDS;
  return Math.max(getGeminiLiveCostMicros(seconds), getGptLiveCostMicros(seconds));
}
