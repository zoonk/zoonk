import "server-only";
import { CLI_CLIENT_ID } from "@zoonk/auth/cli-login-contract";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { approveStaffWrite } from "../staff/staff-write-approval";
import { type StaffWriteHold } from "../staff/staff-write-hold";

/**
 * Ends every CLI login a person has, as the remote kill switch for a lost machine. The provider's
 * refresh tokens carry no link between a login's renewals, so one machine can't be singled out:
 * it would escape by renewing between the admin's list and the revoke. The person logs in again on
 * the machines they still have.
 */
export async function revokeCliLoginsForAdmin({
  approval,
  userId,
}: {
  approval?: PasskeyAssertion;
  userId: string;
}): Promise<StaffWriteHold | { status: "forbidden" | "notFound" | "ready" | "unauthorized" }> {
  const gate = await approveStaffWrite({ approval, write: { kind: "revokeCliLogins", userId } });

  if (gate.status !== "ready") {
    return gate;
  }

  if (!isUuid(userId)) {
    return { status: "notFound" };
  }

  const where = { clientId: CLI_CLIENT_ID, userId };

  const revoked = await prisma.transaction(async (tx) => {
    const accessTokens = await tx.orm.public.OauthAccessToken.where(where).deleteAndCount();
    const refreshTokens = await tx.orm.public.OauthRefreshToken.where(where).deleteAndCount();
    return accessTokens + refreshTokens;
  });

  return { status: revoked > 0 ? "ready" : "notFound" };
}
