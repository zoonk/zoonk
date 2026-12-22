import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { safeAsync } from "@zoonk/utils/error";
import { unstable_rethrow } from "next/navigation";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { getStaffActor } from "../staff/get-staff-actor";
import { StaffInputError, parseStaffInput } from "../staff/input";
import {
  type ContentFixView,
  describePreparedFix,
  logContentFix,
  toContentFixView,
} from "./_utils/content-fix-view";
import {
  type BuiltProposal,
  type FixProposer,
  type ProposedFix,
  buildRevert,
  prepareBatch,
  storeBatch,
} from "./_utils/fix-batch";
import { STAFF_SCOPE } from "./_utils/fix-scope";
import { proposedChange } from "./_utils/prepare-content-fix";
import { getContentFixBatchReviewUrl } from "./batches";
import { contentFixProposalSchema, contentFixRevertSchema } from "./contract";

type ProposeResult =
  | { status: "error" | "forbidden" | "missingScope" | "unauthorized" }
  | { message: string; status: "invalid" | "notFound" }
  | { batchId: string; fixes: ContentFixView[]; reviewUrl: string; status: "proposed" }
  | { fixes: ReturnType<typeof describePreparedFix>[]; status: "checked" };

async function submitBatch(
  proposer: FixProposer,
  proposals: readonly ProposedFix[],
  check: boolean,
): Promise<ProposeResult> {
  const batch = await prepareBatch(proposals, STAFF_SCOPE);

  if ("problems" in batch) {
    return { message: batch.problems.join("\n"), status: "invalid" };
  }

  if (check) {
    return { fixes: batch.prepared.map((entry) => describePreparedFix(entry)), status: "checked" };
  }

  const { batchId, fixes } = await storeBatch({
    batch: batch.prepared,
    proposer,
    scope: STAFF_SCOPE,
  });

  return {
    batchId,
    fixes: fixes.map((fix) => toContentFixView(fix)),
    reviewUrl: getContentFixBatchReviewUrl(batchId),
    status: "proposed",
  };
}

async function buildStaffRevert(body: unknown): Promise<BuiltProposal> {
  return buildRevert(await parseStaffInput(contentFixRevertSchema, body), STAFF_SCOPE);
}

async function buildProposal(body: unknown): Promise<BuiltProposal> {
  const proposal = await parseStaffInput(contentFixProposalSchema, body);
  const fixes = proposal.fixes ?? [{ changes: proposal.changes ?? [] }];

  return {
    proposals: fixes.map((fix) => ({
      changes: fix.changes.map((change) => proposedChange(change, STAFF_SCOPE)),
      feedbackId: fix.feedbackId ?? proposal.feedbackId,
      reason: fix.reason ?? proposal.reason,
    })),
  };
}

type Proposer =
  | { status: "forbidden" | "missingScope" | "unauthorized"; userId?: string }
  | (FixProposer & { status: "ready" });

/** What `ContentFix.proposerClientId` holds for a revert a staff person started in Admin. */
const ADMIN_PROPOSER = "admin";

async function getAdminProposer(): Promise<Proposer> {
  const staff = await getStaffSessionUser();
  return staff.status === "ready" ? { ...staff, clientId: ADMIN_PROPOSER } : staff;
}

async function runProposal({
  action,
  getProposer = () => getStaffActor(STAFF_PROPOSE_SCOPE),
  input,
  toProposal,
}: {
  action: "check" | "propose" | "revert";
  getProposer?: () => Promise<Proposer>;
  input: unknown;
  toProposal: (input: unknown) => Promise<BuiltProposal>;
}): Promise<ProposeResult> {
  const started = performance.now();
  const { data: actor, error: actorError } = await safeAsync(getProposer);

  if (actorError) {
    unstable_rethrow(actorError);
  }

  if (!actor) {
    logContentFix({ action, actorUserId: null, outcome: "error", started });
    return { status: "error" };
  }

  if (actor.status !== "ready") {
    logContentFix({ action, actorUserId: actor.userId ?? null, outcome: actor.status, started });

    return { status: actor.status };
  }

  const log = (outcome: string, batchId?: string) =>
    logContentFix({
      action,
      actorUserId: actor.userId,
      batchId,
      clientId: actor.clientId,
      outcome,
      started,
    });

  const { data: result, error } = await safeAsync(async (): Promise<ProposeResult> => {
    const built = await toProposal(input);
    return "proposals" in built ? submitBatch(actor, built.proposals, action === "check") : built;
  });

  if (error instanceof StaffInputError) {
    log("invalid");
    return { message: error.message, status: "invalid" };
  }

  if (error) {
    log("error");
    throw error;
  }

  log(result.status, result.status === "proposed" ? result.batchId : undefined);
  return result;
}

/**
 * Stores a staff person's proposed fixes for review, from a CLI login allowed to propose. Nothing
 * changes until someone approves them in Admin with a passkey.
 */
export function proposeContentFix(input: unknown, options?: { check?: boolean }) {
  return runProposal({
    action: options?.check ? "check" : "propose",
    input,
    toProposal: buildProposal,
  });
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
