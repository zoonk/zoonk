"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { settleDisputeAction } from "./_actions/settle-dispute";

export function SettleButton({
  consequence,
  disputeId,
  outcome,
  title,
}: {
  consequence: string;
  disputeId: string;
  outcome: "granted" | "kept";
  title: string;
}) {
  const isGranted = outcome === "granted";

  return (
    <AdminConfirmDialog
      action={settleDisputeAction}
      confirmLabel={isGranted ? "Give the page" : "Keep it"}
      description={consequence}
      destructive={isGranted}
      title={title}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          {isGranted ? "Give them the page" : "Keep it with them"}
        </Button>
      }
    >
      <input name="disputeId" type="hidden" value={disputeId} />
      <input name="outcome" type="hidden" value={outcome} />
    </AdminConfirmDialog>
  );
}
