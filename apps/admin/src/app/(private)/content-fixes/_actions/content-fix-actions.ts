"use server";

import { postAdminApi } from "@/lib/admin-api";
import { assertAdmin } from "@/lib/admin-guard";
import { type AdminActionState } from "@/lib/use-admin-action-state";
import {
  type PasskeyApprovalOptions,
  passkeyAssertionSchema,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { getContentFixApprovalOptions } from "@zoonk/core/content-fixes/decide-content-fix";
import { proposeContentFixRevertInAdmin } from "@zoonk/core/content-fixes/propose-content-fix-revert";
import {
  rejectContentFix,
  rejectContentFixBatch,
} from "@zoonk/core/content-fixes/reject-content-fix";
import { parseFormField } from "@zoonk/utils/form";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

/** A decision changes this page, the list and the count in the navigation. */
function showDecision() {
  revalidatePath("/", "layout");
}

export type ApprovalStart =
  | { options: PasskeyApprovalOptions; status: "ready" }
  | { status: "changed" | "failed" | "needsPasskey" };

const selectionSchema = z.object({ batchId: uuidSchema(), fixIds: z.array(uuidSchema()) });
const approvalSchema = z.object({ assertion: passkeyAssertionSchema, batchId: uuidSchema() });

/** The challenge is stored on the selected fixes; only applying them has to run in the API. */
export async function startContentFixApprovalAction(
  input: Unchecked<{ batchId: string; fixIds: string[] }>,
): Promise<ApprovalStart> {
  await assertAdmin();
  const parsed = selectionSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "failed" };
  }

  const result = await getContentFixApprovalOptions(parsed.data);

  if (result.status === "ready" || result.status === "needsPasskey") {
    return result;
  }

  if (result.status === "changed") {
    showDecision();
    return { status: "changed" };
  }

  return { status: "failed" };
}

const decisionSchema = z.discriminatedUnion("status", [
  z.object({ cacheNotified: z.boolean().nullable(), status: z.literal("decided") }),
  z.object({ status: z.literal("approvalExpired") }),
  z.object({ status: z.literal("assertionInvalid") }),
]);

export type ApprovalOutcome =
  | { cacheNotified: boolean | null; status: "decided" }
  | { status: "approvalExpired" | "assertionInvalid" | "failed" };

/**
 * Applies fixes in the API, which is the app that tells Main its cached content changed. The
 * approver's own session token authorizes it there, and core checks the passkey assertion.
 */
async function decideInApi({
  batchId,
  body,
}: {
  batchId: string;
  body: Record<string, unknown>;
}): Promise<ApprovalOutcome> {
  const session = await assertAdmin();

  const response = await postAdminApi({
    body,
    path: `/v1/content-fix-batches/${batchId}/decisions`,
    sessionToken: session.session.token,
  });

  const decision = decisionSchema.safeParse(response.data);

  if (!response.ok || !decision.success) {
    return { status: "failed" };
  }

  if (decision.data.status === "decided") {
    showDecision();
  }

  return decision.data;
}

export async function approveContentFixesAction(
  input: Unchecked<{ assertion: unknown; batchId: string }>,
): Promise<ApprovalOutcome> {
  const parsed = approvalSchema.safeParse(input);

  if (!parsed.success) {
    return { status: "failed" };
  }

  const { assertion, batchId } = parsed.data;
  return decideInApi({ batchId, body: { assertion, decision: "approve" } });
}

/** Finishes what this approver already approved with a passkey, such as after a crash. */
export async function resumeContentFixesAction(
  batchId: Unchecked<string>,
): Promise<ApprovalOutcome> {
  return isUuid(batchId)
    ? decideInApi({ batchId, body: { decision: "resume" } })
    : { status: "failed" };
}

export async function rejectContentFixAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await assertAdmin();
  const submissionId = Date.now();
  const result = await rejectContentFix(parseFormField(formData, "fixId") ?? "");

  if (result.status !== "decided") {
    return { error: "Couldn't reject this fix. Reload the page and try again.", submissionId };
  }

  showDecision();
  return { error: null, submissionId };
}

export type BatchRejectState = AdminActionState & { rejected: number | null };

export async function rejectContentFixBatchAction(
  _previousState: BatchRejectState,
  formData: FormData,
): Promise<BatchRejectState> {
  await assertAdmin();
  const submissionId = Date.now();
  const result = await rejectContentFixBatch(parseFormField(formData, "batchId") ?? "");

  if (result.status !== "decided") {
    return {
      error: "Couldn't reject these fixes. Reload the page and try again.",
      rejected: null,
      submissionId,
    };
  }

  showDecision();
  return { error: null, rejected: result.rejected, submissionId };
}

/**
 * Makes the failed media again through the API, which starts the work at once: Admin holds no
 * secret to start background work itself.
 */
export async function retryContentFixMediaAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const session = await assertAdmin();
  const submissionId = Date.now();
  const fixId = parseFormField(formData, "fixId") ?? "";

  const response = isUuid(fixId)
    ? await postAdminApi({
        body: {},
        path: `/v1/content-fixes/${fixId}/media-retries`,
        sessionToken: session.session.token,
      })
    : null;

  if (!response?.ok) {
    return {
      error: "Couldn't try again. Check that the API is running, then try again.",
      submissionId,
    };
  }

  showDecision();
  return { error: null, submissionId };
}

export async function revertContentFixAction(
  _previousState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await assertAdmin();

  const result = await proposeContentFixRevertInAdmin({
    fixId: parseFormField(formData, "fixId") ?? "",
    reason: parseFormField(formData, "reason") ?? "",
  });

  const [revert] = result.status === "proposed" ? result.fixes : [];

  if (revert) {
    showDecision();
    redirect(`/content-fixes/${revert.id}`);
  }

  return {
    error:
      "message" in result
        ? result.message
        : "Couldn't propose the revert. Reload the page and try again.",
    submissionId: Date.now(),
  };
}
