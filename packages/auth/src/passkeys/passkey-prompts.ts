import { getBrowserCapabilities, startRegistration } from "@simplewebauthn/browser";
import { safeAsync } from "@zoonk/utils/error";
import { API_URL } from "@zoonk/utils/url";
import { createAuthClient } from "better-auth/client";
import { InferServerPlugin as inferServerPlugin } from "better-auth/client/plugins";
import { type auth } from "../auth";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { forgetPasskey } from "./forget-passkey";
import { signWithPasskey } from "./passkey-browser";

const client = createAuthClient({
  basePath: BETTER_AUTH_BASE_PATH,
  plugins: [inferServerPlugin<typeof auth, "passkey">()],
});

/**
 * Passkeys belong to the login page's address. From another of ours, a browser asks that address
 * who may use them, which it learned to do in Chrome 128, Safari 18 and Firefox 152.
 */
async function canRegister(): Promise<boolean> {
  const { relatedOrigins } = await getBrowserCapabilities();

  return (
    relatedOrigins !== "unsupported" || globalThis.location.hostname === new URL(API_URL).hostname
  );
}

/** Better Auth's own client would show `name` as the account's in the device's prompt. */
async function register({ name }: { name?: string }) {
  const { data: options, error } = await client.passkey.generateRegisterOptions();

  if (!options) {
    return { error };
  }

  const { data: response, error: refused } = await safeAsync(() =>
    startRegistration({ optionsJSON: options }),
  );

  return refused ? { error: refused } : client.passkey.verifyRegistration({ name, response });
}

export const prompts = { canRegister, forget: forgetPasskey, register, sign: signWithPasskey };
