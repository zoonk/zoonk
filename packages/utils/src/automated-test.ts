/**
 * The Android app's release build sends this on every API request from Google Play's pre-launch
 * robots (Firebase Test Lab devices) and from emulators. It only lowers what a request gets, so a
 * forged one costs its sender alone.
 */
const AUTOMATED_TEST_HEADER = "zoonk-automated-test";

const AUTOMATED_TEST_HEADER_VALUE = "firebase-test-lab";

export function isAutomatedTestRequest(headers: Pick<Headers, "get"> | null | undefined): boolean {
  return headers?.get(AUTOMATED_TEST_HEADER) === AUTOMATED_TEST_HEADER_VALUE;
}
