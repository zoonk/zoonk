import { getString, isJsonObject } from "@zoonk/utils/json";
import { liveCallFetch } from "../../../_utils/live-call-fetch";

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
    headers: {
      Authorization: `Bearer ${process.env.OPENAI_API_KEY?.trim() ?? ""}`,
      "Content-Type": "application/json",
    },
    method,
    signal,
  });

  // oxlint-disable-next-line zoonk/no-silent-catch -- A body that isn't JSON is told by its status alone.
  const answer: unknown = await response.json().catch(() => null);
  const error = isJsonObject(answer) ? answer.error : null;

  const isOver =
    response.status === NOT_FOUND && getString(error, "code") === "session_id_not_found";

  return { body: answer, isOver, ok: response.ok, status: response.status };
}
