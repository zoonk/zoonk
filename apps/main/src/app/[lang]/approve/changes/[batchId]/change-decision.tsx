"use client";

import { ApprovalFlow } from "../../_components/approval-flow";
import { type ChangeTarget, approveChangesAction } from "./approve-changes-action";

export function ChangeDecision({
  target,
  ...props
}: Omit<React.ComponentProps<typeof ApprovalFlow>, "decide"> & { target: ChangeTarget }) {
  return (
    <ApprovalFlow {...props} decide={(approval) => approveChangesAction({ approval, target })} />
  );
}
