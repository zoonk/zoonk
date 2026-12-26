import { GatewayInvalidRequestError, type GatewayProviderOptions } from "@ai-sdk/gateway";
import { isJsonObject } from "@zoonk/utils/json";
import { type AiExit, announceAiExit, getAiLock } from "../ai-lock";

/** Zero retention also skips our own provider keys, whose terms aren't the gateway's. */
export const KEEPS_NOTHING = {
  disallowPromptTraining: true,
  zeroDataRetention: true,
} satisfies GatewayProviderOptions;

type AiRequest = { body?: unknown; headers?: Headers; url?: string };

function keepsNothing(body: unknown): boolean {
  if (typeof body !== "string") {
    return false;
  }

  const request: unknown = JSON.parse(body);
  const options = isJsonObject(request) ? request.providerOptions : null;
  const gateway = isJsonObject(options) ? options.gateway : null;

  return (
    isJsonObject(gateway) &&
    gateway.disallowPromptTraining === true &&
    gateway.zeroDataRetention === true &&
    gateway.byok === undefined
  );
}

/**
 * The one model a student's voice may go to. The transcribers everyone else gets have no provider that keeps
 * nothing (the gateway's list, 24 Dec 2026), and when this one fails there's no score instead of another one.
 */
export const STUDENT_TRANSCRIBER = "microsoft/mai-transcribe-2.5";

const SENDS_AUDIO = /"mediaType":"audio/u;

/** Whether a voice is on its way to a model that may not hear a student's. */
function isVoiceForOthers({ body, headers, url }: AiRequest): boolean {
  const isTranscription = url?.endsWith("/transcription-model") ?? false;
  const hasAudio = typeof body === "string" && SENDS_AUDIO.test(body);
  return (isTranscription || hasAudio) && headers?.get("ai-model-id") !== STUDENT_TRANSCRIBER;
}

const REFUSED = "This school's AI is off for this work.";
const REFUSED_FOR_STUDENT = "Work about a student only goes to providers that keep nothing.";
const REFUSED_VOICE = "A student's voice only goes to the one transcriber that keeps nothing.";

/** Every way out to a model calls this first. Throws an error the AI SDK doesn't retry. */
export function passAiExit(exit: AiExit, request: AiRequest = {}): void {
  const lock = getAiLock();
  announceAiExit(exit);

  if (lock?.allows === "nothing") {
    throw new GatewayInvalidRequestError({ message: REFUSED });
  }

  if (lock?.allows === "student" && !(exit === "gateway" && keepsNothing(request.body))) {
    throw new GatewayInvalidRequestError({ message: REFUSED_FOR_STUDENT });
  }

  if (lock?.allows === "student" && isVoiceForOthers(request)) {
    throw new GatewayInvalidRequestError({ message: REFUSED_VOICE });
  }
}

export function withAiLock(exit: AiExit, send?: typeof fetch): typeof fetch {
  return async (input, init) => {
    passAiExit(exit, {
      body: init?.body,
      headers: new Headers(init?.headers),
      url: input instanceof Request ? input.url : String(input),
    });

    return (send ?? fetch)(input, init);
  };
}
