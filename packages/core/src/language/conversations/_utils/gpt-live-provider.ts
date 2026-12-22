import "server-only";
import { GPT_LIVE_MODEL, getGptLiveVoice } from "@zoonk/ai/tasks/language/gpt-live/gpt-live-model";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  isGptLiveAvailable,
  isGptLiveSessionOn,
  recordGptLiveUsage,
} from "@zoonk/ai/tasks/language/gpt-live/gpt-live-session";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getGptLiveCostMicros } from "../../../entitlements/limits";
import { type LiveCallClosing, type LiveCallProvider } from "./live-call-provider";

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

export const gptLive: LiveCallProvider = {
  billsFromCreation: true,
  close,
  delegates: true,
  getCostMicros: getGptLiveCostMicros,
  isAvailable: isGptLiveAvailable,
  isOn: isGptLiveSessionOn,
  model: GPT_LIVE_MODEL,
  async open({ instructions, opening, sdp, signal, targetLanguage, turns }, save) {
    const created = await createGptLiveSession({
      greeting: opening,
      instructions,
      sdp,
      signal,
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
  protocol: "gpt-live",
  recordUsage: ({ analytics, runId, seconds }) => recordGptLiveUsage({ analytics, runId, seconds }),
};
