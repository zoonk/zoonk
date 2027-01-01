"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { Button } from "@zoonk/ui/components/button";
import { settleTeacherAloneAction, stopTeacherAloneAction } from "./_actions/settle-teacher-alone";
import { NoteField } from "./note-field";

function Fields({
  admissionId,
  isApproved,
  label,
}: {
  admissionId: string;
  isApproved?: "no" | "yes";
  label: string;
}) {
  return (
    <>
      <input name="admissionId" type="hidden" value={admissionId} />
      {isApproved && <input name="isApproved" type="hidden" value={isApproved} />}
      <NoteField label={label} />
    </>
  );
}

/** Our answer to a teacher alone. No is there from the start, and yes only once their colleague said it. */
export function AnswerTeacherAlone({
  admissionId,
  canApprove,
  teacher,
}: {
  admissionId: string;
  canApprove: boolean;
  teacher: string;
}) {
  return (
    <div className="flex gap-2">
      <AdminConfirmDialog
        action={settleTeacherAloneAction}
        confirmLabel="Not this one"
        description="No student logs in. They read that we couldn’t confirm it, not why, and can ask again."
        title={`Don’t let ${teacher}’s students in?`}
        trigger={
          <Button size="sm" variant="outline">
            Not this one
          </Button>
        }
      >
        <Fields admissionId={admissionId} isApproved="no" label="Why" />
      </AdminConfirmDialog>
      {canApprove && (
        <AdminConfirmDialog
          action={settleTeacherAloneAction}
          confirmLabel="Approve"
          description="Their students can log in. Birth dates, families, photos and health stay closed."
          title={`Let ${teacher}’s students log in?`}
          trigger={<Button size="sm">Approve</Button>}
        >
          <Fields admissionId={admissionId} isApproved="yes" label="What you checked" />
        </AdminConfirmDialog>
      )}
    </div>
  );
}

export function StopTeacherAlone({
  admissionId,
  teacher,
}: {
  admissionId: string;
  teacher: string;
}) {
  return (
    <AdminConfirmDialog
      action={stopTeacherAloneAction}
      confirmLabel="Stop"
      description="Every student is out at once, on every device. What they did stays with the teacher."
      destructive
      title={`Stop ${teacher}’s students from logging in?`}
      trigger={
        <Button size="sm" variant="outline">
          Stop
        </Button>
      }
    >
      <Fields admissionId={admissionId} label="Why" />
    </AdminConfirmDialog>
  );
}
