// By path: the package exports only the gateway fetches built on it.
import {
  NO_AI_SPEND_MESSAGE,
  isAiSpendDisabled,
} from "../../../../packages/ai/src/_utils/no-ai-spend";
import {
  MISSING_LOCAL_KEY,
  localGatewayKey,
} from "../../../../packages/ai/src/local-spend/local-budget";
import { withLocalGateway } from "../../../../packages/ai/src/local-spend/local-gateway";

/**
 * @public `vitest.reread.config.mts` swaps this file in for the gateway's test fetch.
 *
 * A test process gives the gateway a disabled key and this fetch's place, so a re-read sends each
 * call with the development key instead, which the local budget covers.
 */
export const blockTestGatewayFetch: typeof fetch = withLocalGateway(async (input, init) => {
  if (isAiSpendDisabled()) {
    throw new Error(NO_AI_SPEND_MESSAGE);
  }

  const key = localGatewayKey();

  if (!key) {
    throw new Error(MISSING_LOCAL_KEY);
  }

  const headers = new Headers(init?.headers);
  headers.delete("ai-gateway-auth-method");
  headers.set("authorization", `Bearer ${key}`);

  return fetch(input, { ...init, headers });
});
