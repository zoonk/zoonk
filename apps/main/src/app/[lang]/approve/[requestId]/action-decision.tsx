"use client";

import { ApprovalFlow } from "../_components/approval-flow";
import { type RequestTarget, approveRequestAction } from "./approve-request-action";

export function ActionDecision({
  target,
  ...props
}: Omit<React.ComponentProps<typeof ApprovalFlow>, "decide"> & { target: RequestTarget }) {
  return (
    <ApprovalFlow {...props} decide={(approval) => approveRequestAction({ approval, target })} />
  );
}
