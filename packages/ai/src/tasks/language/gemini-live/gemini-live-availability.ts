import { isTestEnvironment } from "../../../_utils/is-test-environment";
import { isAiSpendDisabled } from "../../../_utils/no-ai-spend";

export function isGeminiLiveAvailable(): boolean {
  return (
    (isTestEnvironment() || !isAiSpendDisabled()) &&
    Boolean(process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim())
  );
}
