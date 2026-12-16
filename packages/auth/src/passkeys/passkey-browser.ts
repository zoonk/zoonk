import {
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
} from "@simplewebauthn/browser";
import { safeAsync } from "@zoonk/utils/error";
import { type PasskeyApprovalOptions, type PasskeyAssertion } from "./passkey-approval-contract";

/**
 * Asks the browser for one of the person's passkeys to sign `options`' challenge. Null when they
 * cancel, have none of the allowed passkeys on this device, or the browser has no passkeys.
 */
export async function signWithPasskey(
  options: PasskeyApprovalOptions,
): Promise<PasskeyAssertion | null> {
  // The check loads while the browser's prompt is open; awaiting it first could cost the prompt its tap.
  const contract = safeAsync(() => import("./passkey-approval-contract"));

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- v13 types only known transports but forwards the server's transport strings unchanged to the browser.
  const optionsJSON = options as PublicKeyCredentialRequestOptionsJSON;

  // oxlint-disable-next-line zoonk/no-silent-catch -- A person who cancels or has no passkey here answers null, as documented above.
  const { data } = await safeAsync(() => startAuthentication({ optionsJSON }));
  const { data: schemas } = await contract;

  const assertion = schemas?.passkeyAssertionSchema.safeParse(data);
  return assertion?.success ? assertion.data : null;
}
