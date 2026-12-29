import { passkeyClient } from "@better-auth/passkey/client";
import { getBrowserCapabilities } from "@simplewebauthn/browser";
import { API_URL } from "@zoonk/utils/url";
import { createAuthClient } from "better-auth/client";
import { BETTER_AUTH_BASE_PATH } from "../config";
import { forgetPasskey } from "./forget-passkey";
import { signWithPasskey } from "./passkey-browser";

const client = createAuthClient({ basePath: BETTER_AUTH_BASE_PATH, plugins: [passkeyClient()] });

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

export const prompts = {
  canRegister,
  forget: forgetPasskey,
  register: () => client.passkey.addPasskey(),
  sign: signWithPasskey,
};
