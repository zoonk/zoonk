import { getString, isJsonObject } from "@zoonk/utils/json";
import { passAiExit } from "../../../_utils/ai-exit";
import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { liveCallFetch } from "../../../_utils/live-call-fetch";
import { isAiSpendDisabled } from "../../../_utils/no-ai-spend";

/**
 * Not through the AI SDK: its GPT-Live session refuses `speech_eagerness`, and it can neither hang a
 * session up nor say whether one is still on.
 */
const API_URL = "https://api.openai.com/v1/live/sessions";

const NOT_FOUND = 404;

export type GptLiveAnswer = {
  body: unknown;
  /** The session it names is over: OpenAI doesn't know it anymore. */
  isOver: boolean;
  ok: boolean;
  status: number;
};

/** OpenAI answered the request with an error of its own. */
export class GptLiveError extends Error {
  readonly statusCode: number;

  constructor(action: string, { body, status }: GptLiveAnswer) {
    super(`OpenAI didn't ${action} a GPT-Live session (${status}): ${JSON.stringify(body)}`);
    this.name = "GptLiveError";
    this.statusCode = status;
  }
}

function apiKeyHeader() {
  return { Authorization: `Bearer ${process.env.OPENAI_API_KEY?.trim() ?? ""}` };
}

/** A second connection to a session an app is on, which only hears it. */
export function openGptLiveSideband(sessionId: string): WebSocket {
  passAiExit("live");

  if (isTestEnvironment() || isAiSpendDisabled()) {
    throw new Error("Live call connections are disabled here.");
  }

  const url = `${API_URL.replace("https:", "wss:")}/${encodeURIComponent(sessionId)}/attach`;
  // Node's WebSocket sends headers on the upgrade; the DOM's types leave them out.
  const socket: unknown = Reflect.construct(WebSocket, [url, { headers: apiKeyHeader() }]);

  if (!(socket instanceof WebSocket)) {
    throw new TypeError("Expected a WebSocket.");
  }

  return socket;
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
    // oxlint-disable-next-line zoonk/no-silent-catch -- Plain text is an answer too, told by its status.
  } catch {
    return text;
  }
}

export async function callGptLive({
  body,
  method = "POST",
  path = "",
  signal,
}: {
  body?: unknown;
  method?: "GET" | "POST";
  path?: string;
  signal: AbortSignal;
}): Promise<GptLiveAnswer> {
  const response = await liveCallFetch(`${API_URL}${path}`, {
    ...(body !== undefined && { body: JSON.stringify(body) }),
    headers: { ...apiKeyHeader(), "Content-Type": "application/json" },
    method,
    signal,
  });

  // Read before it's parsed, so an answer that stops halfway is a failed request, not an odd body.
  const answer = parseBody(await response.text());
  const error = isJsonObject(answer) ? answer.error : null;

  const isOver =
    response.status === NOT_FOUND && getString(error, "code") === "session_id_not_found";

  return { body: answer, isOver, ok: response.ok, status: response.status };
}
