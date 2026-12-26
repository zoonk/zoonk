"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { Button } from "@zoonk/ui/components/button";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useState } from "react";
import { settleAgreementAction } from "./_actions/settle-agreement";

export function SettleAgreement({
  agreementId,
  person,
  school,
}: {
  agreementId: string;
  person: string;
  school: string;
}) {
  const [note, setNote] = useState("");

  const fields = (isTheirs: "no" | "yes") => (
    <>
      <input name="agreementId" type="hidden" value={agreementId} />
      <input name="isTheirs" type="hidden" value={isTheirs} />
      <LabeledField label="Who you talked to, and what they said">
        {(id) => (
          <Textarea
            id={id}
            name="note"
            onChange={(event) => setNote(event.target.value)}
            required
            value={note}
          />
        )}
      </LabeledField>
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
