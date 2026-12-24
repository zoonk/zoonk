import "server-only";
import { liveCallFetch } from "../../../_utils/live-call-fetch";
import { assertLiveCallBudget } from "../../../local-spend/live-call-budget";
import { getGptRealtimeKey } from "./gpt-realtime-availability";
import {
  GPT_REALTIME_MODEL,
  GPT_REALTIME_TRANSCRIPTION,
  getGptRealtimeVoice,
} from "./gpt-realtime-model";

export { isGptRealtimeAvailable } from "./gpt-realtime-availability";

/** https://developers.openai.com/api/docs/guides/realtime-webrtc?api=realtime */
const API_URL = "https://api.openai.com/v1/realtime/calls";
const HANG_UP_TIMEOUT_MS = 15_000;
const NOT_FOUND = 404;

/**
 * It starts to answer this soon after the last word, and stops, unheard, when the person goes on: a
 * second and more of silence inside a sentence is theirs.
 */
const SILENCE_MS = 200;

/**
 * Three or four sentences, thought about: far more than one answer on a call takes. It keeps our own page's calls
 * short, and a changed browser can raise it.
 */
const MAX_ANSWER_TOKENS = 1200;

function callOpenAi(url: string, init: Omit<RequestInit, "headers" | "method">): Promise<Response> {
  return liveCallFetch(url, {
    ...init,
    headers: { Authorization: `Bearer ${getGptRealtimeKey()}` },
    method: "POST",
  });
}

async function toError(action: string, response: Response): Promise<Error> {
  const answer = await response.text();
  return new Error(`OpenAI didn't ${action} a realtime call (${response.status}): ${answer}`);
}

/** Starts the call with the app's offer. Who the character is stays the same until it ends. */
export async function createGptRealtimeSession({
  instructions,
  language,
  sdp,
  signal,
  speaker,
}: {
  instructions: string;
  language: string;
  sdp: string;
  signal: AbortSignal;
  speaker: "man" | "woman";
}): Promise<{ sdp: string; sessionId: string }> {
  await assertLiveCallBudget();

  const session = {
    audio: {
      input: {
        transcription: { language, model: GPT_REALTIME_TRANSCRIPTION },
        turn_detection: {
          create_response: true,
          interrupt_response: true,
          silence_duration_ms: SILENCE_MS,
          type: "server_vad",
        },
      },
      output: { voice: getGptRealtimeVoice(speaker) },
    },
    instructions,
    max_output_tokens: MAX_ANSWER_TOKENS,
    model: GPT_REALTIME_MODEL.replace(/^openai\//u, ""),
    output_modalities: ["audio"],
    type: "realtime",
  };

  const body = new FormData();
  body.set("sdp", sdp);
  body.set("session", new Blob([JSON.stringify(session)], { type: "application/json" }));

  const response = await callOpenAi(API_URL, { body, signal });
  const sessionId = response.headers.get("Location")?.split("/").at(-1);

  if (!response.ok || !sessionId) {
    throw await toError("start", response);
  }

  return { sdp: await response.text(), sessionId };
}

/** Resolves once the call is over, saying whether it already was; rejects when OpenAI doesn't say. */
export async function hangUpGptRealtimeSession(
  sessionId: string,
): Promise<"alreadyEnded" | "hungUp"> {
  const response = await callOpenAi(`${API_URL}/${encodeURIComponent(sessionId)}/hangup`, {
    signal: AbortSignal.timeout(HANG_UP_TIMEOUT_MS),
  });

  if (response.ok) {
    return "hungUp";
  }

  if (response.status === NOT_FOUND) {
    return "alreadyEnded";
  }

  throw await toError("hang up", response);
}
