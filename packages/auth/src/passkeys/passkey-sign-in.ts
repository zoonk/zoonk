import {
  browserSupportsWebAuthnAutofill,
  sendSignal,
  startAuthentication,
} from "@simplewebauthn/browser";
import { safeAsync } from "@zoonk/utils/error";
import { createAuthClient } from "better-auth/client";
import { InferServerPlugin as inferServerPlugin } from "better-auth/client/plugins";
import { type auth } from "../auth";
import { BETTER_AUTH_BASE_PATH } from "../config";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey">()],
});

/**
 * `failed`: we couldn't check the passkey they picked. `gone`: it was deleted from their account.
 * `unavailable`: they were never asked for one.
 */
export type PasskeySignIn = "cancelled" | "failed" | "gone" | "signedIn" | "unavailable";

/** A page has one request at a time, so an earlier one still loading must not close the latest's prompt. */
const requests = { latest: 0 };

/**
 * Logs in with a passkey the person picks. With `autofill` the browser shows nothing until they
 * open the suggestions of a field whose `autocomplete` ends in `webauthn`, and offers it there only
 * to someone who has one.
 */
export async function signInWithPasskey({
  autofill = false,
}: { autofill?: boolean } = {}): Promise<PasskeySignIn> {
  if (autofill && !(await browserSupportsWebAuthnAutofill())) {
    return "unavailable";
  }

  requests.latest += 1;
  const request = requests.latest;

  const { data: started, error: lost } = await safeAsync(() =>
    client.passkey.generateAuthenticateOptions(),
  );

  if (request !== requests.latest) {
    return "cancelled";
  }

  const options = started?.data;

  if (lost || !options) {
    return "unavailable";
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- Closing the prompt, or starting another, is how a person says no.
  const { data: response } = await safeAsync(() =>
    startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill }),
  );

  if (!response) {
    return "cancelled";
  }

  const { data: answer, error: dropped } = await safeAsync(() =>
    client.passkey.verifyAuthentication({ response }),
  );

  if (dropped) {
    return "failed";
  }

  if (answer.data) {
    return "signedIn";
  }

  if (answer.error.code !== "PASSKEY_NOT_FOUND" || !options.rpId) {
    return "failed";
  }

  const { rpId } = options;

  // Asks the device to stop offering it; not every browser can.
  await safeAsync(() =>
    sendSignal({ credentialID: response.id, rpID: rpId, signalName: "unknownCredential" }),
  );

  return "gone";
}
