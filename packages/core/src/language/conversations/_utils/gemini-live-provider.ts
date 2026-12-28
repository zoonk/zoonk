import "server-only";
import {
  GEMINI_LIVE_MODEL,
  getGeminiLiveVoice,
} from "@zoonk/ai/tasks/language/gemini-live/gemini-live-model";
import {
  closeGeminiLiveSession,
  connectGeminiLiveSession,
  createGeminiLiveSession,
  isGeminiLiveAvailable,
} from "@zoonk/ai/tasks/language/gemini-live/gemini-live-session";
import { recordGeminiLiveUsage } from "@zoonk/ai/tasks/language/gemini-live/gemini-live-usage";
import { getGeminiLiveCostMicros } from "../../../entitlements/limits";
import { type LiveCallProvider } from "./live-call-provider";

export const geminiLive: LiveCallProvider = {
  close: closeGeminiLiveSession,
  delegates: false,
  getCostMicros: getGeminiLiveCostMicros,
  isAvailable: isGeminiLiveAvailable,
  isOn: null,
  listen: null,
  model: GEMINI_LIVE_MODEL,
  async open({ instructions, pace, sdp, signal, targetLanguage, targetRegion, turns }, start) {
    const voice = getGeminiLiveVoice({ targetLanguage, targetRegion });
    const sessionId = await createGeminiLiveSession({ instructions, pace, signal, turns, voice });

    // Saved before the app can connect, so no call Google bills is one we can't name.
    if (!(await start.save(sessionId))) {
      return null;
    }

    const answer = await connectGeminiLiveSession({ sdp, sessionId, signal });
    return (await start.goLive(sessionId, new Date())) ? { sdp: answer, sessionId } : null;
  },
  protocol: "gemini-live",
  recordUsage: ({ analytics, costMicros, runId }) =>
    recordGeminiLiveUsage({ analytics, costMicros, runId }),
};
