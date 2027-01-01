"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { AdminTargetPicker } from "@/components/admin-target-picker";
import { type AdminTarget } from "@/lib/admin-target";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { useState } from "react";
import { searchExamTargetsAction } from "../../_actions/search-exam-targets";
import { moveExamJobAction } from "../../_actions/write-exams";

/** A job, phase or paper read for the wrong exam: it goes to another one, or to a new one. */
export function MoveJobDialog({
  examId,
  jobId,
  name,
  onOpenChange,
  open,
}: {
  examId: string;
  jobId: string;
  name: string;
  onOpenChange: (open: boolean) => void;
  open: boolean;
}) {
  const [target, setTarget] = useState<AdminTarget | null>(null);
  const [newName, setNewName] = useState("");
  const exam = target?.name ?? newName.trim();

  return (
    <AdminConfirmDialog
      action={moveExamJobAction}
      confirmDisabled={!exam}
      confirmLabel="Move"
      description="Its learners keep their plans. Both exams' pages are written again."
      destructive
      onOpenChange={(next) => {
        setTarget(null);
        onOpenChange(next);
      }}
      open={open}
      title={`Move "${name}" to another exam?`}
    >
      <input name="fromId" type="hidden" value={jobId} />
      <input name="intoId" type="hidden" value={target?.id ?? ""} />

      <AdminTargetPicker
        label="Exam it belongs to"
        onPick={setTarget}
        placeholder="Search exams by name…"
        recordId={examId}
        search={searchExamTargetsAction}
        target={target}
      />

      {target ? null : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="newExamName">Or a new exam</Label>
          <Input
            autoComplete="off"
            id="newExamName"
            maxLength={200}
            name="name"
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Its official name"
            value={newName}
          />
        </div>
      )}
    </AdminConfirmDialog>
  );
}
