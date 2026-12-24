import "server-only";
import { holdOutcome } from "@/lib/staff-approval";
import { type StaffWriteOutcome } from "@/lib/staff-approval-contract";
import { type GiveContractResult } from "@zoonk/core/contracts/give-contract";
import { isStaffWriteHold } from "@zoonk/core/staff/staff-write-hold";

const PROBLEMS = {
  coversOthers: "It's already in a plan that covers others too. Change that one.",
  forbidden: "Only platform admins can give a plan.",
  hasPlan: "Its plans changed since you opened this. Close it and open it again.",
  invalid: "Something here doesn't add up. Check the days and the numbers.",
  notFound: "It isn't here anymore, or somebody already answered its request.",
  paidByCard: "It pays by card. Cancel that in Stripe first.",
  unauthorized: "Only platform admins can give a plan.",
} as const;

/** The form's answer for any product: the passkey to ask for, or why nothing changed. */
export function giveContractOutcome(result: GiveContractResult): StaffWriteOutcome {
  if (isStaffWriteHold(result)) {
    return holdOutcome(result);
  }

  return { approval: null, error: result.status === "given" ? null : PROBLEMS[result.status] };
}

const CHANGE_PROBLEMS = {
  forbidden: "Only platform admins can change this.",
  invalid: "Check what you typed and try again.",
  notFound: "It isn't here anymore.",
  unauthorized: "Only platform admins can change this.",
} as const;

export function changeContractError(result: {
  status: keyof typeof CHANGE_PROBLEMS | "done";
}): string | null {
  return result.status === "done" ? null : CHANGE_PROBLEMS[result.status];
}
