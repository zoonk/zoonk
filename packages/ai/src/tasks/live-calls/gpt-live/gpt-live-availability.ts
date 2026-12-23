import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { isAiSpendDisabled } from "../../../_utils/no-ai-spend";

export function isGptLiveAvailable(): boolean {
  return (
    (isTestEnvironment() || !isAiSpendDisabled()) && Boolean(process.env.OPENAI_API_KEY?.trim())
  );
}
