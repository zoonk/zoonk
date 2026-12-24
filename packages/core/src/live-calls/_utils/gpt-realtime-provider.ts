import "server-only";
import { GPT_REALTIME_MODEL } from "@zoonk/ai/tasks/live-calls/gpt-realtime/gpt-realtime-model";
import {
  createGptRealtimeSession,
  hangUpGptRealtimeSession,
  isGptRealtimeAvailable,
} from "@zoonk/ai/tasks/live-calls/gpt-realtime/gpt-realtime-session";
import { describeGptRealtimeUsage } from "@zoonk/ai/tasks/live-calls/gpt-realtime/gpt-realtime-usage";
import { getGptRealtimeCostMicros } from "../live-call-limits";
import { type LiveCallProvider } from "./live-call-provider";

export const gptRealtime: LiveCallProvider = {
  close: hangUpGptRealtimeSession,
  delegates: false,
  describeUsage: describeGptRealtimeUsage,
  getCostMicros: getGptRealtimeCostMicros,
  isAvailable: isGptRealtimeAvailable,
  // OpenAI doesn't say, so a call that's open counts as one somebody is on.
  isOn: async () => true,
  model: GPT_REALTIME_MODEL,
  async open({ instructions, sdp, signal, speaker = "woman", spoken }, start) {
    const created = await createGptRealtimeSession({
      instructions,
      language: spoken.language,
      sdp,
      signal,
      speaker,
    });

    if (await start.goLive(created.sessionId, new Date())) {
      return created;
    }

    await hangUpGptRealtimeSession(created.sessionId);
    return null;
  },
  protocol: "gpt-realtime",
};
