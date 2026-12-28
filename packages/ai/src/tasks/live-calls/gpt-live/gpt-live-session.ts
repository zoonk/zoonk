import "server-only";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { assertLocalSpend, countLocalSpend } from "../../../local-spend/local-gateway";
import { captureAiGeneration } from "../../../provenance/ai-generation-sink";
import { type ConversationTurn } from "../../language/_utils/conversation-transcript";
import { type GptLiveAnswer, callGptLive } from "./gpt-live-api";
import { GPT_LIVE_MODEL } from "./gpt-live-model";
import { getGptLiveStartupInput } from "./gpt-live-startup-input";
import { describeGptLiveUsage } from "./gpt-live-usage";

export { isOpenAiCallAvailable as isGptLiveAvailable } from "../_utils/openai-key";

/** OpenAI answers a hangup within a second; one for a session that already ended took 6 s. */
const REQUEST_TIMEOUT_MS = 15_000;

const DATA_CHANNEL = {
  allowed_client_events: [
    "session.close",
    "session.commentary.append",
    "session.thinking.append",
    "session.instructions.append",
    "session.input_audio.mute",
    "session.input_audio.unmute",
  ],
  allowed_server_events: [
    { type: "session.started" },
    { type: "session.closed" },
    { type: "session.usage.updated" },
    { type: "session.input_transcript.delta" },
    { type: "session.output_transcript.delta" },
    { type: "session.delegation.created" },
    { type: "session.commentary.appended" },
    { type: "session.thinking.appended" },
    { type: "session.instructions.appended" },
    { type: "session.input_audio.muted" },
    { type: "session.input_audio.unmuted" },
    { type: "error" },
  ],
};

function toError(action: string, { body, status }: GptLiveAnswer) {
  return new Error(
    `OpenAI didn't ${action} a GPT-Live session (${status}): ${JSON.stringify(body)}`,
  );
}

/**
 * `greeting` goes as developer input, so the character can speak first as soon as the app's commentary cue
 * arrives; `turns` go only as what each side said, never as instructions.
 */
export async function createGptLiveSession({
  greeting,
  instructions,
  sdp,
  signal,
  turns,
  voice,
}: {
  greeting: string;
  instructions: string;
  sdp: string;
  signal: AbortSignal;
  turns: readonly ConversationTurn[];
  voice: string;
}): Promise<{ sdp: string; sessionId: string }> {
  await assertLocalSpend();

  const created = await callGptLive({
    body: {
      session: {
        audio: { output: { voice } },
        client: { data_channel: DATA_CHANNEL },
        delegation: { type: "client" },
        input: getGptLiveStartupInput({ greeting, turns }),
        instructions,
        model: GPT_LIVE_MODEL.replace(/^openai\//u, ""),
        // Measured (22 Dec 2026): the default talked over a learner pausing a second inside a
        // sentence in 20 of 47 pauses, and this in 18 of 70.
        speech_eagerness: "low",
        store: false,
      },
      transport: { sdp, type: "webrtc" },
    },
    signal,
  });

  const { session, transport } = isJsonObject(created.body) ? created.body : {};
  const sessionId = getString(session, "id");
  const answer = getString(transport, "sdp");

  if (!created.ok || !sessionId || !answer) {
    throw toError("start", created);
  }

  return { sdp: answer, sessionId };
}

/** Resolves once the session is over, saying whether it already was; rejects when OpenAI doesn't say. */
export async function hangUpGptLiveSession(sessionId: string): Promise<"alreadyEnded" | "hungUp"> {
  const answer = await callGptLive({
    path: `/${encodeURIComponent(sessionId)}/hangup`,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (answer.ok) {
    return "hungUp";
  }

  if (answer.isOver) {
    return "alreadyEnded";
  }

  throw toError("hang up", answer);
}

/**
 * Whether someone may still be on the session, without touching it: a plain request to its `attach`
 * socket is refused as a bad one while it's on, and says there's no such session once it's over.
 */
export async function isGptLiveSessionOn(sessionId: string): Promise<boolean> {
  const answer = await callGptLive({
    method: "GET",
    path: `/${encodeURIComponent(sessionId)}/attach`,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  return !answer.isOver;
}

export async function recordGptLiveUsage(
  usage: Parameters<typeof describeGptLiveUsage>[0],
): Promise<void> {
  const described = describeGptLiveUsage(usage);
  countLocalSpend({ model: GPT_LIVE_MODEL, usd: described.provenance.costUsd });
  await captureAiGeneration(described);
}
