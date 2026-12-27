"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { LabeledField } from "@/components/contracts/labeled-field";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { useState } from "react";
import { changeContentLimitAction } from "./_actions/change-content-limit";

export function EditContentLimit({
  contractId,
  isTrial,
  limitUsd,
}: {
  contractId: string;
  isTrial: boolean;
  limitUsd: number;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState(String(limitUsd));

  return (
    <>
      <Button
        aria-label="Change how much may be written"
        edge="end"
        onClick={() => setOpen(true)}
        size="sm"
        variant="ghost"
      >
        Edit
      </Button>
      <AdminConfirmDialog
        action={changeContentLimitAction}
        confirmLabel="Save"
        description={
          isTrial
            ? "An amount set here is outside what all trials share. Empty goes back to the usual one."
            : "Nothing stops here. We get an email. Empty goes back to the usual amount."
        }
        onOpenChange={setOpen}
        open={open}
        sheet
        title={isTrial ? "Most to write in this trial" : "Tell us past this amount"}
      >
        <input name="contractId" type="hidden" value={contractId} />
        <LabeledField
          label={isTrial ? "Dollars, for all of its days" : "Dollars, in any 12 months"}
        >
          {(id) => (
            <Input
              id={id}
              inputMode="numeric"
              min={0}
              name="usd"
              onChange={(event) => setTyped(event.target.value)}
              step={1}
              type="number"
              value={typed}
            />
          )}
        </LabeledField>
      </AdminConfirmDialog>
    </>
  );
}
