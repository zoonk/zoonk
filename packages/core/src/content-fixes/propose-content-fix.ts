import "server-only";
import { inWaves } from "@zoonk/utils/waves";
import { StaffInputError, parseStaffInput } from "../staff/input";
import { type BuiltProposal } from "./_utils/fix-batch";
import { STAFF_SCOPE } from "./_utils/fix-scope";
import { type ChangeResolver, proposedChange } from "./_utils/prepare-content-fix";
import { runProposal } from "./_utils/run-proposal";
import { contentFixProposalSchema } from "./contract";
import { isDrawingChange, makeDrawingChange } from "./handlers/lesson-screens/make-drawing-change";

/** Each opens a browser of its own, where only a few run at once. */
const DRAWN_AT_ONCE = 2;
/** A few seconds each, all in one request. */
const MOST_DRAWINGS = 20;

async function toResolver(change: unknown): Promise<ChangeResolver> {
  return isDrawingChange(change) ? makeDrawingChange(change) : proposedChange(change, STAFF_SCOPE);
}

async function buildProposal(body: unknown): Promise<BuiltProposal> {
  const proposal = await parseStaffInput(contentFixProposalSchema, body);
  const fixes = proposal.fixes ?? [{ changes: proposal.changes ?? [] }];

  const drawings = fixes.flatMap(({ changes }) =>
    changes.filter((change) => isDrawingChange(change)),
  );

  if (drawings.length > MOST_DRAWINGS) {
    throw new StaffInputError(`Propose up to ${String(MOST_DRAWINGS)} drawings at a time.`);
  }

  return {
    proposals: await inWaves(fixes, DRAWN_AT_ONCE, async (fix) => ({
      changes: await Promise.all(fix.changes.map((change) => toResolver(change))),
      feedbackId: fix.feedbackId ?? proposal.feedbackId,
      reason: fix.reason ?? proposal.reason,
    })),
  };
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
