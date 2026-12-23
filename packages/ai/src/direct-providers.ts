import { createOpenAI } from "@ai-sdk/openai";
import { withAiLock } from "./_utils/ai-exit";
import { blockTestProviderFetch } from "./_utils/block-test-provider-fetch";
import { isTestEnvironment } from "./_utils/is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "./_utils/no-ai-spend";

const isTest = isTestEnvironment();
const noAiSpend = isAiSpendDisabled();

function providerFetch() {
  if (isTest) {
    return blockTestProviderFetch;
  }

  return noAiSpend ? blockAiSpendFetch : undefined;
}

/** Only for what AI Gateway can't serve: evals' GPT-Live calls and batches. */
export const directOpenAI = createOpenAI({
  apiKey: isTest || noAiSpend ? "disabled" : undefined,
  fetch: withAiLock("openai", providerFetch()),
});
