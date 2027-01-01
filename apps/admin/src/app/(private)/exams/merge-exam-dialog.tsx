"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminTargetPicker } from "@/components/admin-target-picker";
import { type AdminTarget } from "@/lib/admin-target";
import { useState } from "react";
import { searchExamTargetsAction } from "./_actions/search-exam-targets";
import { mergeExamAction } from "./_actions/write-exams";

/** One exam stored under two names. */
export function MergeExamDialog({
  examId,
  examName,
  onOpenChange,
  open,
}: {
  examId: string;
  examName: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const [target, setTarget] = useState<AdminTarget | null>(null);

  return (
    <AdminConfirmDialog
      action={mergeExamAction}
      confirmDisabled={!target}
      confirmLabel="Merge"
      description="Its learners, questions and mock exams move to the exam you keep, and its page leads there. Plans for a job both have are built again. This can't be undone."
      destructive
      onOpenChange={onOpenChange}
      open={open}
      title={
        target
          ? `Merge "${examName}" into "${target.name}"?`
          : `Merge "${examName}" into another exam?`
      }
    >
      <input name="fromId" type="hidden" value={examId} />
      <input name="intoId" type="hidden" value={target?.id ?? ""} />
      <AdminTargetPicker
        label="Exam to keep"
        onPick={setTarget}
        placeholder="Search exams by name…"
        recordId={examId}
        search={searchExamTargetsAction}
        target={target}
      />
    </AdminConfirmDialog>
  );
}
