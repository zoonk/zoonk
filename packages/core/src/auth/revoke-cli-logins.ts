import "server-only";
import { CLI_CLIENT_ID } from "@zoonk/auth/cli-login-contract";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, db, matching, tables } from "@zoonk/db";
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

  const where = { clientId: CLI_CLIENT_ID, userId } satisfies Filter<"oauthAccessTokens">;

  const [accessTokens, refreshTokens] = await db.transaction(
    async (tx) =>
      [
        await tx.delete(tables.oauthAccessTokens).where(matching.oauthAccessTokens(where)),
        await tx.delete(tables.oauthRefreshTokens).where(matching.oauthRefreshTokens(where)),
      ] as const,
  );

  const revoked = (accessTokens.rowCount ?? 0) + (refreshTokens.rowCount ?? 0);
  return { status: revoked > 0 ? "ready" : "notFound" };
}
