import "server-only";
import { getGptLiveVoice } from "@zoonk/ai/tasks/live-calls/gpt-live/gpt-live-model";
import { db, foundRow } from "@zoonk/db";
import { gptLive } from "../../../live-calls/_utils/gpt-live-provider";
import { canServerHangUp } from "../../../live-calls/_utils/live-call-providers";
import { type LiveCallDeadlineScheduler } from "../../../live-calls/live-call-contract";
import { type LiveCallScript } from "../../../live-calls/live-call-script-contract";
import { type RedeemLiveCallSdpResult } from "../../../live-calls/redeem-live-call-sdp";
import {
  type ConnectLanguageConversationResult,
  connectLanguageConversation,
} from "../connect-language-conversation";
import {
  type EndLanguageConversationConnectionResult,
  endLanguageConversationConnection,
} from "../end-language-conversation-connection";
import { redeemLanguageCallSdp } from "../redeem-language-call-sdp";
import {
  type GptLiveEndResponse,
  type GptLiveSdpInput,
  type GptLiveSetup,
} from "./gpt-live-contract";

const OPENING_RETRY_MS = 5000;

/** GPT-Live says a commentary cue aloud, and reads a thinking one without a word. */
function say(text: string) {
  return { channel: "commentary" as const, text };
}

function toGptLiveScript({ cues, timing }: LiveCallScript): GptLiveSetup["script"] {
  return {
    cues: {
      checkIn: say(cues.checkIn),
      goodbye: say(cues.goodbye),
      noBackend: {
        channel: "thinking",
        text: "Nothing to look up: answer from your role and your notes.",
      },
      opening: say(cues.opening),
      typedReply: say(cues.typedReply),
    },
    timing: { ...timing, openingRetryMs: OPENING_RETRY_MS },
  };
}

export async function connectGptLiveCall({
  conversationId,
  scheduleDeadline,
  takeover,
}: {
  conversationId: string;
  scheduleDeadline: LiveCallDeadlineScheduler;
  takeover?: boolean;
}): Promise<
  | Exclude<ConnectLanguageConversationResult, { status: "ready" }>
  | { setup: GptLiveSetup; status: "ready" }
> {
  const result = await connectLanguageConversation({
    conversationId,
    providers: [gptLive],
    scheduleDeadline,
    takeover,
  });

  if (result.status === "callInProgress") {
    const held = foundRow(
      await db.query.liveCallConnections.findFirst({ where: { id: result.connectionId } }),
    );

    // These apps answer a call in progress with "Start here", which can't end a Gemini Live call.
    return canServerHangUp(held) ? result : { status: "previousConnectionClosing" };
  }

  if (result.status !== "ready") {
    return result;
  }

  const { targetLanguage } = foundRow(
    await db.query.languageConversations.findFirst({ where: { id: conversationId } }),
  );

  return {
    setup: {
      ...result.setup,
      script: toGptLiveScript(result.setup.script),
      sessionUrl: `/v1/language-conversations/${conversationId}/connections/${result.setup.connectionId}/sdp`,
      voice: getGptLiveVoice(targetLanguage),
    },
    status: "ready",
  };
}

export function redeemGptLiveSdp({
  input,
  ...call
}: {
  connectionId: string;
  conversationId: string;
  input: GptLiveSdpInput;
}): Promise<RedeemLiveCallSdpResult> {
  const { sdp, sessionConfig } = input;
  const turns = sessionConfig?.providerOptions?.zoonk?.turns;

  return redeemLanguageCallSdp({
    ...call,
    hearCall: null,
    input: { sdp, turns },
    providers: [gptLive],
  });
}

export async function endGptLiveCall(call: {
  connectionId: string;
  conversationId: string;
}): Promise<
  | Exclude<EndLanguageConversationConnectionResult, { status: "ended" }>
  | GptLiveEndResponse
  | { status: "previousConnectionClosing" }
> {
  const result = await endLanguageConversationConnection(call);

  if (result.status !== "ended") {
    return result;
  }

  const { endReason, state } = foundRow(
    await db.query.liveCallConnections.findFirst({ where: { id: call.connectionId } }),
  );

  // These apps take a "closed" for the end of it and never ask again.
  return state === "ended"
    ? { endReason, status: "closed" }
    : { status: "previousConnectionClosing" };
}
