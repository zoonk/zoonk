import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { isAiSpendDisabled } from "../../../_utils/no-ai-spend";

/**
 * A key of its own, from an OpenAI project with a hard monthly limit, and never the one other calls use: OpenAI
 * bills this voice by the token, and whoever is on a call can change its session from their browser. That limit
 * is what holds the cost, since our minutes don't.
 */
export function getGptRealtimeKey(): string {
  return process.env.OPENAI_PRACTICE_API_KEY?.trim() ?? "";
}

export function isGptRealtimeAvailable(): boolean {
  return (isTestEnvironment() || !isAiSpendDisabled()) && getGptRealtimeKey() !== "";
}
