import { createOpenAI } from "@ai-sdk/openai";
import { withAiLock } from "./_utils/ai-exit";
import { isTestEnvironment } from "./_utils/is-test-environment";
import { liveCallFetch } from "./_utils/live-call-fetch";
import { isAiSpendDisabled } from "./_utils/no-ai-spend";

const isTest = isTestEnvironment();
const noAiSpend = isAiSpendDisabled();

/** Only for what AI Gateway can't serve: evals' GPT-Live calls and batches. */
export const directOpenAI = createOpenAI({
  apiKey: isTest || noAiSpend ? "disabled" : undefined,
  fetch: withAiLock("openai", liveCallFetch),
});
