export const NO_AI_SPEND_MESSAGE = "Paid AI calls are disabled by ZOONK_NO_AI_SPEND.";

/**
 * Any value but 0 blocks paid AI. `hold` also keeps a model call made inside an API workflow run
 * waiting instead of failing, so a generation stays in progress (the API's no-spend gateway fetch).
 * A test run's own fetches win over it: they never reach a provider, and E2E builds answer with them.
 */
export function isAiSpendDisabled(): boolean {
  const value = process.env.ZOONK_NO_AI_SPEND?.trim();
  return Boolean(value && value !== "0");
}

export const blockAiSpendFetch: typeof fetch = async () => {
  throw new Error(NO_AI_SPEND_MESSAGE);
};

export function holdsAiCalls(): boolean {
  return process.env.ZOONK_NO_AI_SPEND?.trim() === "hold";
}
