import { type LiveCallScript } from "./live-call-script-contract";

/** Measured on Gemini Live (24 Dec 2026): 6 to 9 s from the person's last word to the goodbye's. */
export const GOODBYE_MS = 8000;

/** What a live voice needs to end any call well, whoever it belongs to. */
const VOICE_TIMING = {
  answerWaitMs: 8000,
  characterQuietMs: 1500,
  goodbyeQuietMs: 3000,
  goodbyeRetryMs: 8000,
};

/** How far into a silence each thing happens. A check-in as late as the goodbye never happens. */
export type LiveCallSilence = {
  /** The character asks once whether anyone is there. */
  checkInMs: number;
  /** The character says goodbye and the call ends. */
  goodbyeMs: number;
  /** The screen says there's no rush. */
  hintMs: number;
};

export function getLiveCallTiming({
  checkInMs,
  goodbyeMs,
  hintMs,
}: LiveCallSilence): LiveCallScript["timing"] {
  return { ...VOICE_TIMING, checkInMs, quietGoodbyeMs: goodbyeMs, quietHintMs: hintMs };
}
