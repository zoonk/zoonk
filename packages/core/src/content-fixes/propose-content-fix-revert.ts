import "server-only";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { parseStaffInput } from "../staff/input";
import { type BuiltProposal, buildRevert } from "./_utils/fix-batch";
import { STAFF_SCOPE } from "./_utils/fix-scope";
import { type Proposer, runProposal } from "./_utils/run-proposal";
import { contentFixRevertSchema } from "./contract";

async function buildStaffRevert(body: unknown): Promise<BuiltProposal> {
  return buildRevert(await parseStaffInput(contentFixRevertSchema, body), STAFF_SCOPE);
}

/** What `ContentFix.proposerClientId` holds for a revert a staff person started in Admin. */
const ADMIN_PROPOSER = "admin";

async function getAdminProposer(): Promise<Proposer> {
  const staff = await getStaffSessionUser();
  return staff.status === "ready" ? { ...staff, clientId: ADMIN_PROPOSER } : staff;
}

/**
 * Proposes putting back what an applied fix replaced, or what every applied fix of a batch
 * replaced, as a new batch reviewed like any other.
 */
export function proposeContentFixRevert(input: unknown) {
  return runProposal({ action: "revert", input, toProposal: buildStaffRevert });
}

/**
 * Admin's Revert: the same reviewed proposal, from the signed-in staff person's session instead of
 * a CLI login. It changes nothing until someone approves it with a passkey.
 */
export function proposeContentFixRevertInAdmin(input: { fixId: string; reason: string }) {
  return runProposal({
    action: "revert",
    getProposer: getAdminProposer,
    input,
    toProposal: buildStaffRevert,
  });
}
