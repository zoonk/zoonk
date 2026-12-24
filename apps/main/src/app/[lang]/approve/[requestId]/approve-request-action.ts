"use server";

import { passkeyAssertionSchema } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { approveBrandAction } from "@zoonk/core/brands/approvals/brand-action-approval";
import { leaveFromAction } from "@zoonk/learner-web/lib/leave-from-action";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { z } from "zod";
import { type ApprovalResult } from "../_components/approval-result";

const targetSchema = z.object({ requestId: z.string(), reviewed: z.string() });

export type RequestTarget = z.infer<typeof targetSchema>;

const inputSchema = z.object({ approval: passkeyAssertionSchema.optional(), target: targetSchema });

export async function approveRequestAction(
  input: Unchecked<z.input<typeof inputSchema>>,
): Promise<ApprovalResult> {
  const parsed = inputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("approveRequestAction", parsed.error);
    return { problem: "failed", status: "problem" };
  }

  const { approval, target } = parsed.data;
  const result = await approveBrandAction({ ...target, approval });

  switch (result.status) {
    case "approvalNeeded":
      return result;
    case "needsPasskey":
      return { status: "needsPasskey" };
    case "done":
      return leaveFromAction(result.returnTo);
    case "running":
      return { status: "partly" };
    case "refused":
      return { problem: result.problem, status: "problem" };
    case "notFound":
      return { problem: "gone", status: "problem" };
    case "approvalRefused":
    case "changed":
    case "forbidden":
    case "unauthorized":
      return { problem: result.status, status: "problem" };
    default:
      return result satisfies never;
  }
}
