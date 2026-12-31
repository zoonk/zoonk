import { browserSupportsWebAuthnAutofill, startAuthentication } from "@simplewebauthn/browser";
import { safeAsync } from "@zoonk/utils/error";
import { getString } from "@zoonk/utils/json";
import { reportFailure } from "@zoonk/utils/logger";
import { createAuthClient } from "better-auth/client";
import { InferServerPlugin as inferServerPlugin } from "better-auth/client/plugins";
import { type auth } from "../auth";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { forgetPasskey } from "./forget-passkey";
import { PASSKEY_ATTEMPT_HEADER } from "./passkey-attempt-contract";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey">()],
});

/**
 * `failed`: we couldn't check the passkey they picked. `gone`: it was deleted from their account.
 * `refused`: the browser or the device wouldn't ask for one. `unavailable`: they were never asked.
 */
export type PasskeySignIn =
  | "cancelled"
  | "failed"
  | "gone"
  | "refused"
  | "signedIn"
  | "unavailable";

/** Closing the prompt, leaving it too long or starting another is how a person says no. */
const DECLINED = new Set(["AbortError", "NotAllowedError"]);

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

  const { data: response, error: refusal } = await safeAsync(() =>
    startAuthentication({ optionsJSON: options, useBrowserAutofill: autofill }),
  );

  if (!response) {
    const cause = getString(refusal, "name") ?? "unknown";

    if (autofill || DECLINED.has(cause)) {
      return "cancelled";
    }

    reportFailure("Passkey login refused", { key: cause });
    return "refused";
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

  await forgetPasskey({ credentialId: response.id, rpId: options.rpId });

  return "gone";
}
