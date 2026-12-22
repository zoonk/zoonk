"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { takeDownPageAction } from "./_actions/take-down-page";

export function TakeDownButton({
  organizationId,
  website,
}: {
  organizationId: string;
  website: string;
}) {
  return (
    <AdminConfirmDialog
      action={takeDownPageAction}
      confirmLabel="Take down"
      description="Nobody can open it anymore, its team included, and typing the website never makes it again. A paid plan ends now, with a last bill for what it used."
      destructive
      title={`Take down ${website}'s page?`}
      trigger={
        <Button
          aria-label={`Take down ${website}'s page`}
          className={ROW_BUTTON_CLASS}
          size="sm"
          variant="ghost"
        >
          Take down
        </Button>
      }
    >
      <input name="organizationId" type="hidden" value={organizationId} />
    </AdminConfirmDialog>
  );
}
