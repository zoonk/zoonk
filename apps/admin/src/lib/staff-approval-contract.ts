import { type PasskeyApprovalOptions } from "@zoonk/auth/passkeys/passkey-approval-contract";

/** The form field that carries what the staff person's passkey signed. */
export const APPROVAL_FIELD = "approval";

/**
 * A high-impact write's answer: `approval` asks the staff person's passkey to sign it before it
 * runs, and `error` says why nothing changed.
 */
export type StaffWriteOutcome = { approval: PasskeyApprovalOptions | null; error: string | null };
