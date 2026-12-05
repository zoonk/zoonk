import { GatewayInvalidRequestError, type GatewayProviderSettings } from "@ai-sdk/gateway";
import { NO_AI_SPEND_MESSAGE } from "./no-ai-spend";

/**
 * The Gateway SDK retries unknown fetch failures as 500s, so this throws a non-retryable error.
 * The API's builds put the fetch that holds calls inside workflow runs in its place.
 */
export const noAiSpendGatewayFetch: NonNullable<GatewayProviderSettings["fetch"]> = async () => {
  throw new GatewayInvalidRequestError({ message: NO_AI_SPEND_MESSAGE });
};
