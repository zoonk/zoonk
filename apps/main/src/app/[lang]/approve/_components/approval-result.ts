import { type PasskeyApprovalOptions } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type BrandActionProblem } from "@zoonk/core/brands/approvals/define-brand-action";

export type ApprovalProblem =
  | BrandActionProblem
  | "approvalRefused"
  | "changed"
  | "failed"
  | "forbidden"
  | "subscriptionNeeded"
  | "unauthorized";

/** What keeps the person on the page: an approval that's done opens where they came from. */
export type ApprovalResult =
  | { options: PasskeyApprovalOptions; status: "approvalNeeded" }
  | { status: "needsPasskey" }
  /** The page itself shows what happened. */
  | { status: "partly" }
  | { problem: ApprovalProblem; status: "problem" };
