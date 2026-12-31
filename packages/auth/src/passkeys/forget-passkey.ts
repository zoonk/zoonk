import { sendSignal } from "@simplewebauthn/browser";
import { safeAsync } from "@zoonk/utils/error";
import { type DeletedPasskey } from "./passkey-change-contract";

/** Asks the device to stop offering a passkey its account no longer has; not every browser can. */
export async function forgetPasskey({ credentialId, rpId }: DeletedPasskey): Promise<void> {
  await safeAsync(() =>
    sendSignal({ credentialID: credentialId, rpID: rpId, signalName: "unknownCredential" }),
  );
}
