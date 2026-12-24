"use server";

import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  approveBrandChanges,
  resumeBrandChanges,
} from "@zoonk/core/brands/changes/decide-brand-changes";
import { getBrandChangeReview } from "@zoonk/core/brands/changes/get-brand-change-review";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { type ApprovalResult } from "../../_components/approval-result";

const targetSchema = z.object({
  batchId: z.string(),
  finishing: z.boolean(),
  fixIds: z.array(z.string()),
  organizationId: z.string(),
  reviewed: z.string(),
});

export type ChangeTarget = z.infer<typeof targetSchema>;

const inputSchema = z.object({ approval: passkeyAssertionSchema.optional(), target: targetSchema });

export async function approveChangesAction(
  input: Unchecked<z.input<typeof inputSchema>>,
): Promise<ApprovalResult> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("approveChangesAction", parsed.error);
    return { problem: "failed", status: "problem" };
  }

  const { approval, target } = parsed.data;
  const { batchId, finishing, organizationId } = target;

  const result =
    finishing && target.fixIds.length === 0
      ? await resumeBrandChanges({ batchId, organizationId })
      : await approveBrandChanges({ ...target, approval });

  switch (result.status) {
    case "approvalNeeded":
      return result;
    case "needsPasskey":
      return { status: "needsPasskey" };
    case "decided":
      return finishDecision({
        batchId,
        isWhole: result.fixes.every((fix) => fix.status === "applied"),
      });
    case "notFound":
      return { problem: "gone", status: "problem" };
    case "approvalRefused":
    case "changed":
    case "forbidden":
    case "subscriptionNeeded":
    case "unauthorized":
      return { problem: result.status, status: "problem" };
    default:
      return result satisfies never;
  }
}

/** What couldn't be published stays on this page, which says why; a clean one goes back to the dashboard. */
async function finishDecision({
  batchId,
  isWhole,
}: {
  batchId: string;
  isWhole: boolean;
}): Promise<ApprovalResult> {
  const review = isWhole ? await getBrandChangeReview({ batchId }) : null;

  return review?.status === "ready" ? leaveFromAction(review.returnTo) : { status: "partly" };
}
