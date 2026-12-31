import "server-only";
import {
  GPT_LIVE_MODEL,
  getGptLiveVoice,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-model";
import {
  createGptLiveSession,
  hangUpGptLiveSession,
  isGptLiveAvailable,
  isGptLiveSessionOn,
  recordGptLiveUsage,
} from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-session";
import { listenToGptLiveSession } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-sideband";
import { describeGptLiveUsage } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-usage";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getGptLiveCostMicros } from "../live-call-limits";
import { type LiveCallClosing, type LiveCallProvider } from "./live-call-provider";
import { secondsBetween } from "./seconds-between";

/**
 * OpenAI can answer 503 even for a session it already closed, so a hangup it doesn't confirm still
 * ends the call, as if someone was on it: waiting for proof would block the learner's next call for
 * good. A session whose app vanished closes itself soon after.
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

/** Measured: a session OpenAI made and nobody joined closed itself after this long. */
const UNCLAIMED_SESSION_SECONDS = 28;

export const gptLive: LiveCallProvider = {
  close,
  delegates: true,
  describeUsage: describeGptLiveUsage,
  getCostMicros: getGptLiveCostMicros,
  isAvailable: isGptLiveAvailable,
  isOn: isGptLiveSessionOn,
  listen: listenToGptLiveSession,
  model: GPT_LIVE_MODEL,
  async open({ instructions, opening, sdp, signal, speaker, spoken, turns, usage }, start) {
    const startedAt = new Date();

    const created = await safeAsync(() =>
      createGptLiveSession({
        greeting: opening,
        instructions,
        sdp,
        signal,
        turns,
        voice: getGptLiveVoice(spoken.language, speaker),
      }),
    );

    if (created.error) {
      // OpenAI may have made a session without our hearing its name, and it bills from there.
      if (created.error.name === "TimeoutError") {
        await recordGptLiveUsage({ ...usage, seconds: UNCLAIMED_SESSION_SECONDS });
      }

      throw created.error;
    }

    const { sessionId } = created.data;
    const live = await safeAsync(() => start.goLive(sessionId, startedAt));

    if (live.data) {
      return created.data;
    }

    await close(sessionId);
    await recordGptLiveUsage({ ...usage, seconds: secondsBetween(startedAt, new Date()) });

    if (live.error) {
      throw live.error;
    }

    return null;
  },
  protocol: "gpt-live",
};
