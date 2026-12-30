/** Refusals about our own account, not about what the app sent. */
const OUR_REFUSALS = { forbidden: 403, rateLimited: 429, timedOut: 408, unauthorized: 401 };

const FIRST_REFUSAL = 400;
const FIRST_OUTAGE = 500;

/** Whether a call failed to start for us or its provider, and not for the offer its app sent. */
export function isOurFailure(error: Error): boolean {
  const status = "statusCode" in error ? Number(error.statusCode) : FIRST_OUTAGE;

  return (
    status < FIRST_REFUSAL || status >= FIRST_OUTAGE || Object.values(OUR_REFUSALS).includes(status)
  );
}
