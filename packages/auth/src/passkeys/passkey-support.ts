import { browserSupportsPasskeys, platformAuthenticatorIsAvailable } from "@simplewebauthn/browser";
import { logWarning } from "@zoonk/utils/logger";

async function detectPasskeys(): Promise<boolean> {
  // Safari made passkeys two years before it could say so (17.4), so ask about its screen lock too.
  return (await browserSupportsPasskeys()) || (await platformAuthenticatorIsAvailable());
}

/** Whether this browser can make a passkey, on this device or on the person's phone. */
export function supportsPasskeys(): Promise<boolean> {
  return detectPasskeys().catch((error: unknown) => {
    logWarning("Passkey support is unknown, so none is offered", error);
    return false;
  });
}
