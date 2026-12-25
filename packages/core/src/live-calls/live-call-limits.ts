import { type LiveCallPurpose } from "@zoonk/ai/tasks/live-calls/live-call-purpose";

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

/** What checking a language call as it goes costs. Each line of a practice is marked, and paid for, by itself. */
const CALL_CHECKS_COST_MICROS: Record<LiveCallPurpose, number> = { language: 10_000, practice: 0 };

/** Connection overhead reserves money without reducing the learner's allowed talk time. */
const LIVE_CALL_OVERHEAD_SECONDS = 15;

/**
 * After the talk time, so the character can say goodbye once the learner has had their last word.
 * Held in the deadline and the reserved money, never in the learner's call minutes.
 */
export const LIVE_CALL_WRAP_UP_SECONDS = 45;
export const LIVE_CALL_ATTEMPTS_PER_DAY = 30;
export const LIVE_CALL_CONNECT_WINDOW_SECONDS = 60;

export function getGeminiLiveCostMicros(
  seconds: number,
  purpose: LiveCallPurpose = "language",
): number {
  return (
    CALL_CHECKS_COST_MICROS[purpose] +
    Math.ceil(
      seconds * GEMINI_SECOND_COST_MICROS + seconds ** 2 * GEMINI_SECOND_SQUARED_COST_MICROS,
    )
  );
}

export function getGptLiveCostMicros(
  seconds: number,
  purpose: LiveCallPurpose = "language",
): number {
  return (
    CALL_CHECKS_COST_MICROS[purpose] +
    Math.ceil(
      (Math.max(GPT_LEAST_BILLED_SECONDS, seconds) * GPT_MINUTE_COST_MICROS) / SECONDS_PER_MINUTE,
    )
  );
}

/**
 * What a call holding these talk seconds reserves, with its overhead and its wrap-up: enough for
 * either model, since the one that takes the call is known only once it's connected.
 */
export function getLiveCallReservationMicros(talkSeconds: number): number {
  const seconds = talkSeconds + LIVE_CALL_WRAP_UP_SECONDS + LIVE_CALL_OVERHEAD_SECONDS;
  return Math.max(getGeminiLiveCostMicros(seconds), getGptLiveCostMicros(seconds));
}
