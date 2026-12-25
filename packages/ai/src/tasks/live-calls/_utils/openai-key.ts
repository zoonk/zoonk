import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { isAiSpendDisabled } from "../../../_utils/no-ai-spend";

function getOpenAiKey(): string {
  return process.env.OPENAI_API_KEY?.trim() ?? "";
}

export function getOpenAiAuthorization(): { Authorization: string } {
  return { Authorization: `Bearer ${getOpenAiKey()}` };
}

export function isOpenAiCallAvailable(): boolean {
  return (isTestEnvironment() || !isAiSpendDisabled()) && getOpenAiKey() !== "";
}
