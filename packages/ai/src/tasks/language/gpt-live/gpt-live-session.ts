import "server-only";
import { getString, isJsonObject } from "@zoonk/utils/json";
import { blockTestProviderFetch } from "../../../_utils/block-test-provider-fetch";
import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "../../../_utils/no-ai-spend";
import { directOpenAI } from "../../../direct-providers";
import { checkLocalBudget } from "../../../local-spend/local-budget";
import { isLocalRun } from "../../../local-spend/local-gateway";
import { computeCallCostUsd } from "../../../pricing/call-cost";
import { type AiGenerationContext } from "../../../provenance/ai-generation-event";
import { captureAiGeneration } from "../../../provenance/ai-generation-sink";
import { type LiveCallTurn } from "../_utils/live-call-startup-input";
import { LIVE_CONVERSATION_PROMPT_VERSION } from "../live-conversation-instructions";
import { GPT_LIVE_MODEL } from "./gpt-live-model";
import { getGptLiveStartupInput } from "./gpt-live-startup-input";

const CREATE_TIMEOUT_MS = 30_000;

/** OpenAI answers a hangup within a second; one for a session that already ended took 6 s. */
const HANGUP_TIMEOUT_MS = 15_000;

const NOT_FOUND = 404;

export function isGptLiveAvailable(): boolean {
  return (
    (isTestEnvironment() || !isAiSpendDisabled()) && Boolean(process.env.OPENAI_API_KEY?.trim())
  );
}

/** `api` is explicit because the SDK sends an id it doesn't list to the older Realtime API. */
function getModel() {
  return directOpenAI.experimental_realtime(GPT_LIVE_MODEL.replace(/^openai\//u, ""), {
    api: "live",
  });
}

function getHangUpFetch(): typeof fetch {
  if (isTestEnvironment()) {
    return blockTestProviderFetch;
  }

  return isAiSpendDisabled() ? blockAiSpendFetch : fetch;
}

/**
 * Starts the session with the app's offer. `greeting` starts it as developer input, so the character
 * can speak first as soon as the app's commentary cue arrives; `turns`, the call so far, come before
 * it only as what each side said, never as instructions.
 */
export async function createGptLiveSession({
  greeting,
  instructions,
  sdp,
  turns,
  voice,
}: {
  greeting: string;
  instructions: string;
  sdp: string;
  turns: readonly LiveCallTurn[];
  voice: string;
}): Promise<{ sdp: string; sessionId: string }> {
  // OpenAI answers directly, outside the local AI key's budget, so a call from a contributor's
  // machine starts only while that budget has something left.
  if (isLocalRun() && !isTestEnvironment()) {
    const overBudget = await checkLocalBudget({ needUsd: 0, unknown: true });

    if (overBudget) {
      throw new Error(overBudget);
    }
  }

  return getModel().doCreateWebRTCSession({
    abortSignal: AbortSignal.timeout(CREATE_TIMEOUT_MS),
    sdp,
    sessionConfig: {
      instructions,
      providerOptions: {
        openai: {
          client: {
            dataChannel: {
              allowedClientEvents: [
                "session.close",
                "session.commentary.append",
                "session.thinking.append",
                "session.instructions.append",
                "session.input_audio.mute",
                "session.input_audio.unmute",
              ],
              allowedServerEvents: [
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
            },
          },
          delegation: { type: "client" },
          input: getGptLiveStartupInput({ greeting, turns }),
          store: false,
        },
      },
      voice,
    },
  });
}

/** OpenAI's answer for a session that doesn't exist anymore: it already ended. */
async function isAlreadyEnded(response: Response): Promise<boolean> {
  if (response.status !== NOT_FOUND) {
    return false;
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A body that isn't JSON just isn't OpenAI's "already ended" answer.
  const body: unknown = await response.json().catch(() => null);
  const error = isJsonObject(body) ? body.error : null;

  return getString(error, "code") === "session_id_not_found";
}

/** Resolves once the session is over, saying whether it already was; rejects when OpenAI doesn't say. */
export async function hangUpGptLiveSession(sessionId: string): Promise<"alreadyEnded" | "hungUp"> {
  // The SDK has no hangup helper: the session's REST path sits beside its WebSocket one.
  const { headers, url } = await getModel().getServerWebSocketConfig();
  const endpoint = new URL(`${url}/${encodeURIComponent(sessionId)}/hangup`);
  endpoint.protocol = endpoint.protocol === "ws:" ? "http:" : "https:";

  const response = await getHangUpFetch()(endpoint, {
    headers,
    method: "POST",
    signal: AbortSignal.timeout(HANGUP_TIMEOUT_MS),
  });

  if (response.ok) {
    return "hungUp";
  }

  if (await isAlreadyEnded(response.clone())) {
    return "alreadyEnded";
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- The status alone is thrown next when the body can't be read.
  const body = await response.text().catch(() => "");
  throw new Error(`OpenAI didn't hang up a GPT-Live session (${response.status}): ${body}`);
}

/** GPT-Live bills the session per second, silence included, and at least 15 seconds. */
const LEAST_BILLED_SECONDS = 15;

export async function recordGptLiveUsage({
  analytics,
  runId,
  seconds,
}: {
  analytics?: AiGenerationContext;
  runId: string;
  seconds: number;
}): Promise<void> {
  const usage = { audioSeconds: Math.max(LEAST_BILLED_SECONDS, seconds) };

  await captureAiGeneration({
    context: analytics,
    provenance: {
      costUsd: computeCallCostUsd({ model: GPT_LIVE_MODEL, usage }),
      generatedAt: new Date().toISOString(),
      latencyMs: 0,
      model: GPT_LIVE_MODEL,
      promptVersion: LIVE_CONVERSATION_PROMPT_VERSION,
      provider: "openai",
      requestedModel: GPT_LIVE_MODEL,
      runId,
      usage,
    },
    task: "live-conversation",
  });
}
