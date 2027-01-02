import "server-only";
import { createHash } from "node:crypto";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type StaffSessionRefusal, getStaffSessionUser } from "./_utils/staff-session";
import { type StaffWriteHold } from "./staff-write-hold";

/**
 * A high-impact Admin write, with every input that decides what it does, so a passkey that
 * approved one write can't approve another.
 */
export type StaffWrite = {
  kind:
    | "banUser"
    | "changeContentLimit"
    | "changePlan"
    | "clearBirthYear"
    | "endContract"
    | "eraseMemoryFact"
    | "extendTrial"
    | "freshnessCommand"
    | "giveContract"
    | "inviteSchoolLeaders"
    | "liftAiCeiling"
    | "makeBrandPages"
    | "makePage"
    | "remakeBrandPage"
    | "removeBrandPage"
    | "mergeExam"
    | "mergeExamJob"
    | "mergeSkill"
    | "moveExamJob"
    | "nameBrandPage"
    | "openSchoolCustomer"
    | "openTeamsCompany"
    | "redraftSetAsideLesson"
    | "regenerateLessons"
    | "renameCourse"
    | "restorePersonPage"
    | "takeDownPersonPage"
    | "resetExamSkillGraph"
    | "revokeCliLogins"
    | "revokeSessions"
    | "rewriteReviewFlag"
    | "setAnalyticsDisabled"
    | "setMissingAudio"
    | "settleBrandClaim"
    | "settleSchoolAgreement"
    | "settleTeacherAlone"
    | "stopTeacherAlone"
    | "unbanUser"
    | "undoBrandHandover"
    | "unsubscribeNewsletter";
} & Record<string, boolean | number | string | null | undefined>;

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

  // Loaded only once a staff person writes: Admin's pages import this module for its reads.
  const { passPasskeyGate } = await import("../approvals/passkey-gate");

  const gate = await passPasskeyGate({
    approval,
    identifier: identifierOf({ userId: staff.userId, write }),
    userId: staff.userId,
  });

  return gate.status === "approved" ? staff : gate;
}
