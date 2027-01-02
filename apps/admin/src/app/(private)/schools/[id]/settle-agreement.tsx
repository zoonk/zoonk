"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { Button } from "@zoonk/ui/components/button";
import { settleAgreementAction } from "./_actions/settle-agreement";
import { NoteField } from "./note-field";

export function SettleAgreement({
  agreementId,
  person,
  school,
}: {
  agreementId: string;
  person: string;
  school: string;
}) {
  const fields = (isTheirs: "no" | "yes") => (
    <>
      <input name="agreementId" type="hidden" value={agreementId} />
      <input name="isTheirs" type="hidden" value={isTheirs} />
      <NoteField label="Who you talked to, and what they said" />
    </>
  );

  return (
    <div className="flex gap-2">
      <AdminConfirmDialog
        action={settleAgreementAction}
        confirmLabel="Not them"
        description="It stays a practice space, with first names only. They can ask again."
        title={`${person} doesn’t answer for ${school}?`}
        trigger={
          <Button size="sm" variant="outline">
            Not them
          </Button>
        }
      >
        {fields("no")}
      </AdminConfirmDialog>
      <AdminConfirmDialog
        action={settleAgreementAction}
        confirmLabel="Confirm"
        description="It can keep birth dates and families, and students can sign in."
        title={`Confirm ${person} for ${school}?`}
        trigger={<Button size="sm">Confirmed</Button>}
      >
        {fields("yes")}
      </AdminConfirmDialog>
    </div>
  );
}
