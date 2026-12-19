"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { MailXIcon } from "lucide-react";
import { unsubscribeNewsletterAction } from "./_actions/unsubscribe-newsletter";

export function UnsubscribeNewsletterForm({
  email,
  subscriberId,
}: {
  email: string;
  subscriberId: string;
}) {
  return (
    <AdminConfirmDialog
      action={unsubscribeNewsletterAction}
      confirmLabel="Unsubscribe"
      description="The address stops getting the newsletter. Only its owner can turn it back on, from their account."
      destructive
      title={`Unsubscribe ${email}?`}
      trigger={
        <Button
          className={ROW_BUTTON_CLASS}
          icon={<MailXIcon aria-hidden="true" />}
          size="sm"
          variant="outline"
        >
          Unsubscribe
        </Button>
      }
    >
      <input name="subscriberId" type="hidden" value={subscriberId} />
    </AdminConfirmDialog>
  );
}
