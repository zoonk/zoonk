import "server-only";
import {
  createPasskeyApprovalOptions,
  verifyPasskeyApproval,
} from "@zoonk/auth/passkeys/passkey-approval";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { storeSingleUseValue, takeSingleUseValue } from "@zoonk/auth/passkeys/single-use-values";

export type PasskeyHold =
  | { options: PasskeyApprovalOptions; status: "approvalNeeded" }
  | { status: "approvalRefused" | "needsPasskey" };

/**
 * One decision, approved by one of `userId`'s own passkeys. Without `approval` it returns a
 * single-use challenge kept under `identifier`, which names the person and everything the decision
 * is about, so a signature for one decision never approves another. A signature is spent on its
 * first use.
 */
export async function passPasskeyGate({
  approval,
  identifier,
  origin,
  userId,
}: {
  approval?: PasskeyAssertion;
  identifier: string;
  /** The app whose page signs, when it isn't Admin. */
  origin?: string;
  userId: string;
}): Promise<PasskeyHold | { status: "approved" }> {
  if (!approval) {
    const options = await createPasskeyApprovalOptions(userId);

    if (!options) {
      return { status: "needsPasskey" };
    }

    await storeSingleUseValue({ identifier, ttlMs: options.timeout, value: options.challenge });
    return { options, status: "approvalNeeded" };
  }

  const expectedChallenge = await takeSingleUseValue(identifier);

  const verified =
    expectedChallenge !== null &&
    (await verifyPasskeyApproval({ assertion: approval, expectedChallenge, origin, userId }));

  return { status: verified ? "approved" : "approvalRefused" };
}
