import "server-only";
import { createHash } from "node:crypto";
import {
  createPasskeyApprovalOptions,
  verifyPasskeyApproval,
} from "@zoonk/auth/passkeys/passkey-approval";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { storeSingleUseValue, takeSingleUseValue } from "@zoonk/auth/passkeys/single-use-values";
import {
  type StaffSessionRefusal,
  getStaffSessionUser,
} from "./content-fixes/_utils/staff-session";

/**
 * A high-impact Admin write, with every input that decides what it does, so a passkey that
 * approved one write can't approve another.
 */
export type StaffWrite = {
  kind:
    | "banUser"
    | "changePlan"
    | "eraseMemoryFact"
    | "freshnessCommand"
    | "mergeSkill"
    | "regenerateLessons"
    | "renameCourse"
    | "resetExamSkillGraph"
    | "revokeCliLogins"
    | "revokeSessions"
    | "rewriteReviewFlag"
    | "setAnalyticsDisabled"
    | "setMissingAudio"
    | "unbanUser";
} & Record<string, boolean | number | string | null | undefined>;

/**
 * Why a write didn't run yet: it waits for the staff person's passkey (`approvalNeeded` carries
 * what the browser signs), the signature didn't match this write, or they have no passkey.
 */
export type StaffWriteHold =
  | { options: PasskeyApprovalOptions; status: "approvalNeeded" }
  | { status: "approvalRefused" | "needsPasskey" };

type StaffWriteGate = StaffSessionRefusal | StaffWriteHold | { status: "ready"; userId: string };

/** Key order doesn't change the write, and an absent input is the same as `undefined`. */
function digestOf(write: StaffWrite): string {
  const entries = Object.entries(write)
    .filter(([, value]) => value !== undefined)
    .toSorted(([a], [b]) => a.localeCompare(b));

  return createHash("sha256").update(JSON.stringify(entries)).digest("base64url");
}

function identifierOf({ userId, write }: { userId: string; write: StaffWrite }): string {
  return `staff-write:${userId}:${digestOf(write)}`;
}

/**
 * The one check every high-impact Admin write passes, wherever it's called from. A signed-in
 * staff session alone isn't enough, since an agent driving that browser or a stolen cookie has
 * one: without `approval` it returns a single-use challenge bound to this person and this exact
 * write, and the write runs only once one of their own passkeys signs it with user verification
 * on Admin's page, within a few minutes. A signature is spent on its first use.
 */
export async function approveStaffWrite({
  approval,
  write,
}: {
  approval?: PasskeyAssertion;
  write: StaffWrite;
}): Promise<StaffWriteGate> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const identifier = identifierOf({ userId: staff.userId, write });

  if (!approval) {
    const options = await createPasskeyApprovalOptions(staff.userId);

    if (!options) {
      return { status: "needsPasskey" };
    }

    await storeSingleUseValue({ identifier, ttlMs: options.timeout, value: options.challenge });
    return { options, status: "approvalNeeded" };
  }

  const expectedChallenge = await takeSingleUseValue(identifier);

  if (!expectedChallenge) {
    return { status: "approvalRefused" };
  }

  const verified = await verifyPasskeyApproval({
    assertion: approval,
    expectedChallenge,
    userId: staff.userId,
  });

  return verified ? staff : { status: "approvalRefused" };
}
