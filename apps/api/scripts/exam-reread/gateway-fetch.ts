// By path: the package exports only the gateway fetches built on it.
import {
  NO_AI_SPEND_MESSAGE,
  isAiSpendDisabled,
} from "../../../../packages/ai/src/_utils/no-ai-spend";

/** The gateway's key, or the Vercel login `vercel env pull` writes to `apps/api/.env`. */
function readCredential(): [string, string][] {
  const key = process.env.AI_GATEWAY_API_KEY;

  if (key) {
    return [["authorization", `Bearer ${key}`]];
  }

  const token = process.env.VERCEL_OIDC_TOKEN;

  if (token) {
    return [
      ["ai-gateway-auth-method", "oidc"],
      ["authorization", `Bearer ${token}`],
    ];
  }

  throw new Error(
    "No AI Gateway credential: run `vercel env pull` in apps/api or set AI_GATEWAY_API_KEY.",
  );
}

/**
 * @public `vitest.reread.config.mts` swaps this file in for the gateway's test fetch.
 *
 * A test process gives the gateway a disabled key and this fetch's place, so a re-read sends each
 * call with this machine's own credential instead.
 */
export const blockTestGatewayFetch: typeof fetch = async (input, init) => {
  if (isAiSpendDisabled()) {
    throw new Error(NO_AI_SPEND_MESSAGE);
  }

  const headers = new Headers(init?.headers);
  readCredential().forEach(([name, value]) => headers.set(name, value));

  return fetch(input, { ...init, headers });
};
