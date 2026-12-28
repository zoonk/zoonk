import { browserSupportsPasskeys } from "@simplewebauthn/browser";
import { logWarning } from "@zoonk/utils/logger";

/** Whether this browser can make a passkey, on this device or on the person's phone. */
export function supportsPasskeys(): Promise<boolean> {
  return browserSupportsPasskeys().catch((error: unknown) => {
    logWarning("Passkey support is unknown, so none is offered", error);
    return false;
  });
}
