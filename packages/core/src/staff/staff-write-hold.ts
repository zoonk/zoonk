import { type PasskeyHold } from "../approvals/passkey-gate";

/**
 * Why a write didn't run yet: it waits for the staff person's passkey (`approvalNeeded` carries
 * what the browser signs), the signature didn't match this write, or they have no passkey.
 */
export type StaffWriteHold = PasskeyHold;

export function isStaffWriteHold(result: { status: string }): result is StaffWriteHold {
  return ["approvalNeeded", "approvalRefused", "needsPasskey"].includes(result.status);
}
