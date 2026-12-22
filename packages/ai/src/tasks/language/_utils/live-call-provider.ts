import { getString, isJsonObject } from "@zoonk/utils/json";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "../../../_utils/no-ai-spend";

/**
 * Not through AI Gateway: it serves Gemini Live only as a WebSocket whose instructions the browser
 * sends, while Google's own API lets the server fix them and answer the app's WebRTC offer.
 */
const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

const SOCKET_URL = `${API_URL.replace("https:", "wss:")}/live`;

/** Google answered the request with an error of its own. */
export class LiveCallProviderError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, body: string) {
    super(`Google refused a Live call request (${statusCode}): ${body}`);
    this.name = "LiveCallProviderError";
    this.statusCode = statusCode;
  }
}

function apiKeyHeader(): Record<string, string> {
  return { "x-goog-api-key": process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim() ?? "" };
}

function getLiveCallFetch(): typeof fetch {
  if (isTestEnvironment()) {
    return blockTestProviderFetch;
  }

  return isAiSpendDisabled() ? blockAiSpendFetch : fetch;
}

const liveCallFetch = getLiveCallFetch();

/** `token` stands in for our key, so what it opens can't change the call's instructions. */
export async function postLiveCall({
  body,
  path = "",
  signal,
  token,
}: {
  body: unknown;
  path?: string;
  signal: AbortSignal;
  token?: string;
}): Promise<unknown> {
  const query = token ? `?auth_token=${encodeURIComponent(token)}` : "";

  const response = await liveCallFetch(`${API_URL}${path}${query}`, {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(token ? {} : apiKeyHeader()) },
    method: "POST",
    signal,
  });

  if (!response.ok) {
    throw new LiveCallProviderError(response.status, await response.text());
  }

  return response.json();
}

export function openLiveCallSocket(): WebSocket {
  if (isTestEnvironment() || isAiSpendDisabled()) {
    throw new Error("Live call connections are disabled here.");
  }

  // Node's WebSocket sends headers on the upgrade; the DOM's types leave them out.
  const socket: unknown = Reflect.construct(WebSocket, [SOCKET_URL, { headers: apiKeyHeader() }]);

  if (!(socket instanceof WebSocket)) {
    throw new TypeError("Expected a WebSocket.");
  }

  return socket;
}

type LiveCallSocketEvent = { error: string | null; type: string | null };

/** One message may hold several events. */
export function readLiveCallEvents(data: ArrayBuffer | string): LiveCallSocketEvent[] {
  const text = typeof data === "string" ? data : new TextDecoder().decode(data);
  const message: unknown = JSON.parse(text);

  const events =
    isJsonObject(message) && Array.isArray(message.events) ? message.events : [message];

  return events.map((event: unknown) => ({
    error: getString(isJsonObject(event) ? event.error : null, "message") ?? null,
    type: getString(event, "event_type") ?? null,
  }));
}
