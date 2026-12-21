import { createGateway } from "@ai-sdk/gateway";
// By package name, not path, so the API's builds can swap the kill switches (its next.config.ts).
import { blockTestGatewayFetch } from "@zoonk/ai/_utils/block-test-gateway-fetch";
import { noAiSpendGatewayFetch } from "@zoonk/ai/_utils/no-ai-spend-gateway-fetch";
import { wrapProvider } from "ai";
import { isTestEnvironment } from "./_utils/is-test-environment";
import { isAiSpendDisabled } from "./_utils/no-ai-spend";
import { noPromptTrainingImageMiddleware, noPromptTrainingMiddleware } from "./data-protection";
import { isLocalRun, withLocalGateway } from "./local-spend/local-gateway";
import { localTierMiddleware } from "./local-spend/local-tier";
import { promptCacheMiddleware } from "./prompt-cache";
import { billedCallMiddleware } from "./provenance/billed-calls";

const isTest = isTestEnvironment();
const noAiSpend = isAiSpendDisabled();
const isLocal = isLocalRun();

function gatewayFetch() {
  if (isTest) {
    return blockTestGatewayFetch;
  }

  if (noAiSpend) {
    return noAiSpendGatewayFetch;
  }

  return isLocal ? withLocalGateway() : undefined;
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
    ...(isLocal ? [localTierMiddleware] : []),
  ],
  provider: zoonkGateway,
});
