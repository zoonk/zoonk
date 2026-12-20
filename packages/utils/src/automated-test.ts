/**
 * Firebase Test Lab sets this on its devices, Google Play's pre-launch reports among them, and the
 * Android app sends it on every API request. It only lowers what a request gets, so a forged one
 * costs its sender alone.
 */
export const AUTOMATED_TEST_HEADER = "zoonk-automated-test";

export const AUTOMATED_TEST_HEADER_VALUE = "firebase-test-lab";

export function isAutomatedTestRequest(headers: Pick<Headers, "get"> | null | undefined): boolean {
  return headers?.get(AUTOMATED_TEST_HEADER) === AUTOMATED_TEST_HEADER_VALUE;
}
