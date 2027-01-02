"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon } from "lucide-react";
import { settleLawChangeAction } from "./_actions/settle-law-change";

export function SettleLawChange({
  hash,
  name,
  url,
}: {
  hash: string | null;
  name: string;
  url: string;
}) {
  return (
    <AdminConfirmDialog
      action={settleLawChangeAction}
      confirmLabel="They’re right"
      description="This change leaves the list for good. The page is checked against what it says now."
      title={`Are our cards right about ${name}?`}
      trigger={
        <Button icon={<CheckIcon aria-hidden="true" />} size="sm" variant="outline">
          Our cards are right
        </Button>
      }
    >
      <input name="url" type="hidden" value={url} />
      <input name="hash" type="hidden" value={hash ?? ""} />
    </AdminConfirmDialog>
  );
}
