import { GatewayInvalidRequestError, type GatewayProviderOptions } from "@ai-sdk/gateway";
import { isJsonObject } from "@zoonk/utils/json";
import { type AiExit, announceAiExit, getAiLock } from "../ai-lock";

/** Zero retention also skips our own provider keys, whose terms aren't the gateway's. */
export const KEEPS_NOTHING = {
  disallowPromptTraining: true,
  zeroDataRetention: true,
} satisfies GatewayProviderOptions;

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

const REFUSED = "This school's AI is off for this work.";
const REFUSED_FOR_STUDENT = "Work about a student only goes to providers that keep nothing.";

/** Every way out to a model calls this first. Throws an error the AI SDK doesn't retry. */
export function passAiExit(exit: AiExit, body?: unknown): void {
  const lock = getAiLock();
  announceAiExit(exit);

  if (lock?.allows === "nothing") {
    throw new GatewayInvalidRequestError({ message: REFUSED });
  }

  if (lock?.allows === "student" && !(exit === "gateway" && keepsNothing(body))) {
    throw new GatewayInvalidRequestError({ message: REFUSED_FOR_STUDENT });
  }
}

export function withAiLock(exit: AiExit, send?: typeof fetch): typeof fetch {
  return async (input, init) => {
    passAiExit(exit, init?.body);
    return (send ?? fetch)(input, init);
  };
}
