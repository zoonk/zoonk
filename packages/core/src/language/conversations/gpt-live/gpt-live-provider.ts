import "server-only";
import { GPT_LIVE_MODEL, getGptLiveVoice } from "@zoonk/ai/tasks/language/gpt-live/gpt-live-model";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  isGptLiveAvailable,
  recordGptLiveUsage,
} from "@zoonk/ai/tasks/language/gpt-live/gpt-live-session";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { type LiveCallClosing, type LiveCallProvider } from "../_utils/live-call-providers";

/**
 * OpenAI can answer 503 even for a session it already closed, so a hangup it doesn't confirm still
 * ends the call, as if someone was on it: waiting for proof would block the learner's next call for
 * good. Measured: a session whose app vanished closed itself about 28 s later.
 */
async function close(sessionId: string): Promise<LiveCallClosing> {
  const { data, error } = await safeAsync(() => hangUpGptLiveSession(sessionId));

  if (error) {
    logWarning("[live-calls] OpenAI didn't confirm a hangup; the call ends anyway:", {
      error,
      sessionId,
    });
  }

  return data ?? "hungUp";
}

const MINUTE_COST_MICROS = 50_000;
const SECONDS_PER_MINUTE = 60;
const CALL_CHECKS_COST_MICROS = 10_000;

/** GPT-Live bills at least this much of a session. */
const LEAST_BILLED_SECONDS = 15;

export const gptLive: LiveCallProvider = {
  billsFromCreation: true,
  close,
  delegates: true,
  getCostMicros: (seconds) =>
    CALL_CHECKS_COST_MICROS +
    Math.ceil((Math.max(LEAST_BILLED_SECONDS, seconds) * MINUTE_COST_MICROS) / SECONDS_PER_MINUTE),
  isAvailable: isGptLiveAvailable,
  model: GPT_LIVE_MODEL,
  async open({ instructions, opening, sdp, targetLanguage, turns }, save) {
    const created = await createGptLiveSession({
      greeting: opening,
      instructions,
      sdp,
      turns,
      voice: getGptLiveVoice(targetLanguage),
    });

    const saved = await safeAsync(() => save(created.sessionId));

    if (saved.data) {
      return created;
    }

    await close(created.sessionId);

    if (saved.error) {
      throw saved.error;
    }

    return null;
  },
  recordUsage: ({ analytics, runId, seconds }) => recordGptLiveUsage({ analytics, runId, seconds }),
};
