import "server-only";
import {
  closeLiveCallSession,
  connectLiveCallSession,
  createLiveCallSession,
  isLiveCallAvailable,
} from "@zoonk/ai/tasks/language/live-call-session";
import {
  LIVE_CONVERSATION_MODEL,
  type LiveConversationVoice,
} from "@zoonk/ai/tasks/language/live-conversation-models";
import { recordLiveConversationUsage } from "@zoonk/ai/tasks/language/live-conversation-usage";
import { type LiveCallConnection } from "@zoonk/db";
import { getLiveCallCostMicros } from "../../../entitlements/limits";
import { type ConversationTurn } from "../conversation-contract";
import { gptLive } from "../gpt-live/gpt-live-provider";

export type LiveCallClosing = "alreadyEnded" | "ended" | "held" | "hungUp";

export type StartingLiveCall = {
  instructions: string;
  opening: string;
  pace: "conversation" | "exam";
  sdp: string;
  targetLanguage: string;
  turns: readonly ConversationTurn[];
  voice: LiveConversationVoice;
};

type LiveCallUsage = {
  analytics?: { contentScope: "personal"; distinctId: string };
  costMicros: number;
  runId: string;
  seconds: number;
};

export type LiveCallProvider = {
  /** Its clock starts as the session is asked for, so a start that fails can cost too. */
  billsFromCreation: boolean;
  /**
   * `hungUp`: someone was on it until now. `alreadyEnded`: nobody has been for a while. `held`: an
   * app still is, and only that app can end the call. Rejects without proof.
   */
  close: (sessionId: string) => Promise<LiveCallClosing>;
  delegates: boolean;
  getCostMicros: (seconds: number) => number;
  isAvailable: () => boolean;
  model: string;
  /** Answers the app's offer. `save` keeps the session's name, and says no once the call is unwanted. */
  open: (
    call: StartingLiveCall,
    save: (sessionId: string) => Promise<boolean>,
  ) => Promise<{ sdp: string; sessionId: string } | null>;
  recordUsage: (usage: LiveCallUsage) => Promise<void>;
};

export const geminiLive: LiveCallProvider = {
  billsFromCreation: false,
  close: closeLiveCallSession,
  delegates: false,
  getCostMicros: getLiveCallCostMicros,
  isAvailable: isLiveCallAvailable,
  model: LIVE_CONVERSATION_MODEL,
  async open({ instructions, pace, sdp, turns, voice }, save) {
    const sessionId = await createLiveCallSession({ instructions, pace, turns, voice });

    // Saved before the app can connect, so no call Google bills is one we can't name.
    return (await save(sessionId))
      ? { sdp: await connectLiveCallSession({ sdp, sessionId }), sessionId }
      : null;
  },
  recordUsage: ({ analytics, costMicros, runId }) =>
    recordLiveConversationUsage({ analytics, costMicros, runId }),
};

export function getLiveCallProvider(model: string | null): LiveCallProvider {
  return model === geminiLive.model ? geminiLive : gptLive;
}

/** Only GPT-Live lets the server end a call an app is on. */
export function canServerHangUp({ liveModel }: Pick<LiveCallConnection, "liveModel">): boolean {
  return getLiveCallProvider(liveModel) === gptLive;
}
