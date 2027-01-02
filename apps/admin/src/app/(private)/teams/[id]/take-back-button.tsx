"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { WhyField } from "@/components/contracts/why-field";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { endPlanAction } from "./_actions/end-plan";

/** For a plan that didn't start yet. It ends today, so it never does. */
export function TakeBackButton({
  companyId,
  contractId,
  startsOn,
  today,
}: {
  companyId: string;
  contractId: string;
  startsOn: string;
  today: string;
}) {
  return (
    <AdminConfirmDialog
      action={endPlanAction}
      confirmLabel="Take it back"
      description="It never starts, and a plan it has now goes on as it was agreed."
      destructive
      title={`Take back the plan from ${startsOn}?`}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          Take it back
        </Button>
      }
    >
      <input name="contractId" type="hidden" value={contractId} />
      <input name="companyId" type="hidden" value={companyId} />
      <input name="lastDay" type="hidden" value={today} />
      <WhyField required />
    </AdminConfirmDialog>
  );
}
