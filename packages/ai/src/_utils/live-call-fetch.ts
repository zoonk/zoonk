import { withAiLock } from "./ai-exit";
import { blockTestProviderFetch } from "./block-test-provider-fetch";
import { isTestEnvironment } from "./is-test-environment";
import { blockAiSpendFetch, isAiSpendDisabled } from "./no-ai-spend";

function getLiveCallFetch(): typeof fetch {
  if (isTestEnvironment()) {
    return blockTestProviderFetch;
  }

  return isAiSpendDisabled() ? blockAiSpendFetch : fetch;
}

/** The live models answer our server directly, outside AI Gateway and its spend guards. */
export const liveCallFetch = withAiLock("live", getLiveCallFetch());
