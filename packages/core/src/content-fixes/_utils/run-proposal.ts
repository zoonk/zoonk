import "server-only";
import { STAFF_PROPOSE_SCOPE } from "@zoonk/auth/cli-login-contract";
import { safeAsync } from "@zoonk/utils/error";
import { unstable_rethrow } from "next/navigation";
import { getStaffActor } from "../../staff/get-staff-actor";
import { StaffInputError } from "../../staff/input";
import { getContentFixBatchReviewUrl } from "../batches";
import {
  type ContentFixView,
  describePreparedFix,
  logContentFix,
  toContentFixView,
} from "./content-fix-view";
import {
  type BuiltProposal,
  type FixProposer,
  type ProposedFix,
  prepareBatch,
  storeBatch,
} from "./fix-batch";
import { STAFF_SCOPE } from "./fix-scope";

export type ProposeResult =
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

export type Proposer =
  | { status: "forbidden" | "missingScope" | "unauthorized"; userId?: string }
  | (FixProposer & { status: "ready" });

/** Stores what a staff person proposes, or only checks it, and logs who did. */
export async function runProposal({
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
