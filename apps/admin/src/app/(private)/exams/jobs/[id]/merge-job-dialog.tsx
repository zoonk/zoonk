"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminTargetOptions } from "@/components/admin-target-picker";
import { type AdminTarget } from "@/lib/admin-target";
import { useState } from "react";
import { mergeExamJobAction } from "../../_actions/write-exams";

/** One job, phase or paper read under two names. */
export function MergeJobDialog({
  jobId,
  name,
  onOpenChange,
  open,
  others,
}: {
  jobId: string;
  name: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
  others: AdminTarget[];
}) {
  const [target, setTarget] = useState<AdminTarget | null>(null);

  return (
    <AdminConfirmDialog
      action={mergeExamJobAction}
      confirmDisabled={!target}
      confirmLabel="Merge"
      description="Its learners study the one you keep from now on, with what they finished. Their plans are built again. This can't be undone."
      destructive
      onOpenChange={onOpenChange}
      open={open}
      title={
        target ? `Merge "${name}" into "${target.name}"?` : `Merge "${name}" into another job?`
      }
    >
      <input name="fromId" type="hidden" value={jobId} />
      <input name="intoId" type="hidden" value={target?.id ?? ""} />
      <AdminTargetOptions label="Job to keep" onPick={setTarget} target={target} targets={others} />
    </AdminConfirmDialog>
  );
}
