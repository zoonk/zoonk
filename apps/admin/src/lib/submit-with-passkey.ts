import { signWithPasskey } from "@zoonk/auth/passkeys/passkey-browser";
import { currentVisit } from "@zoonk/ui/lib/page-visit";
import { APPROVAL_FIELD, type StaffWriteOutcome } from "./staff-approval-contract";

const NOT_SIGNED = "Your passkey didn't confirm, so nothing changed. Try again.";

/**
 * Sends a high-impact write the way the server asks for it: when it answers with a challenge,
 * one of the staff person's passkeys signs it and the same form goes again with the signature.
 */
export async function submitWithPasskey<Outcome extends Partial<StaffWriteOutcome>>(
  action: (formData: FormData) => Promise<Outcome>,
  formData: FormData,
): Promise<Outcome> {
  const here = currentVisit();
  formData.delete(APPROVAL_FIELD);
  const first = await action(formData);

  if (!first.approval) {
    return first;
  }

  const assertion = here() && (await signWithPasskey(first.approval));

  if (!assertion || !here()) {
    return { ...first, approval: null, error: NOT_SIGNED };
  }

  formData.set(APPROVAL_FIELD, JSON.stringify(assertion));
  const signed = await action(formData);

  return signed.approval ? { ...signed, approval: null, error: NOT_SIGNED } : signed;
}
