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
import { PASSKEY_ATTEMPT_HEADER } from "./passkey-attempt-contract";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey">()],
});

/**
 * `failed`: we couldn't check the passkey they picked. `gone`: it was deleted from their account.
 * `unavailable`: they were never asked for one.
 */
export type PasskeySignIn = "cancelled" | "failed" | "gone" | "signedIn" | "unavailable";

type Attempt = { options: Parameters<typeof startAuthentication>[0]["optionsJSON"]; token: string };

/**
 * A page has one prompt at a time, so the field's suggestions and the button share an attempt until
 * a passkey answers it, and an earlier request still loading must not close the latest's prompt.
 */
const page: { attempt: Promise<Attempt | null> | null; latest: number } = {
  attempt: null,
  latest: 0,
};

async function startAttempt(): Promise<Attempt | null> {
  const answered = new Headers();

  const { data: started, error } = await safeAsync(() =>
    client.passkey.generateAuthenticateOptions({
      fetchOptions: {
        onSuccess: ({ response }) => {
          answered.set(PASSKEY_ATTEMPT_HEADER, response.headers.get(PASSKEY_ATTEMPT_HEADER) ?? "");
        },
      },
    }),
  );

  const token = answered.get(PASSKEY_ATTEMPT_HEADER);
  return error || !started.data || !token ? null : { options: started.data, token };
}

/**
 * Logs in with a passkey the person picks. With `autofill` the browser shows nothing until they
 * open the suggestions of a field whose `autocomplete` ends in `webauthn`, and offers it there only
 * to someone who has one.
 */
export async function signInWithPasskey({
  autofill = false,
}: { autofill?: boolean } = {}): Promise<PasskeySignIn> {
  page.latest += 1;
  const request = page.latest;

  if (autofill && !(await browserSupportsWebAuthnAutofill())) {
    return "unavailable";
  }

  page.attempt ??= startAttempt();
  const attempt = await page.attempt;

  if (!attempt) {
    page.attempt = null;
  }

  if (request !== page.latest) {
    return "cancelled";
  }

  if (!attempt) {
    return "unavailable";
  }

  const { options, token } = attempt;

  // oxlint-disable-next-line zoonk/no-silent-catch -- Closing the prompt, or starting another, is how a person says no.
  const { data: response } = await safeAsync(() =>
    startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill }),
  );

  if (!response) {
    return "cancelled";
  }

  page.attempt = null;

  const { data: answer, error: dropped } = await safeAsync(() =>
    client.passkey.verifyAuthentication({
      fetchOptions: { headers: { [PASSKEY_ATTEMPT_HEADER]: token } },
      response,
    }),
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
