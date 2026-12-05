import { createGateway } from "@ai-sdk/gateway";
// By package name, not path, so the API's builds can swap the kill switches (its next.config.ts).
import { blockTestGatewayFetch } from "@zoonk/ai/_utils/block-test-gateway-fetch";
import { noAiSpendGatewayFetch } from "@zoonk/ai/_utils/no-ai-spend-gateway-fetch";
import { wrapProvider } from "ai";
import { isTestEnvironment } from "./_utils/is-test-environment";
import { isAiSpendDisabled } from "./_utils/no-ai-spend";
import { noPromptTrainingImageMiddleware, noPromptTrainingMiddleware } from "./data-protection";
import { promptCacheMiddleware } from "./prompt-cache";
import { billedCallMiddleware } from "./provenance/billed-calls";

const isTest = isTestEnvironment();
const noAiSpend = isAiSpendDisabled();

function gatewayFetch() {
  if (noAiSpend) {
    return noAiSpendGatewayFetch;
  }

  return isTest ? blockTestGatewayFetch : undefined;
}

export const zoonkGateway = createGateway({
  apiKey: isTest || noAiSpend ? "disabled" : undefined,
  fetch: gatewayFetch(),
  headers: { "http-referer": "https://www.zoonk.com", "x-title": "Zoonk" },
});

/**
 * `wrapProvider` takes no speech or transcription middleware, so those calls pass
 * `NO_PROMPT_TRAINING` themselves.
 */
export const zoonkDefaultProvider = wrapProvider({
  imageModelMiddleware: noPromptTrainingImageMiddleware,
  languageModelMiddleware: [
    noPromptTrainingMiddleware,
    promptCacheMiddleware,
    billedCallMiddleware,
  ],
  provider: zoonkGateway,
});
