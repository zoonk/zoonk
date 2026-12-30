"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { keepPageAction, restorePageAction, takeDownPageAction } from "./_actions/settle-report";
import { REPORT_REASONS } from "./report-reasons";

export function KeepButton({
  isDown = false,
  name,
  target,
}: {
  isDown?: boolean;
  name: string;
  target: { id: string; kind: "brand" | "person" };
}) {
  const label = isDown ? "Leave it down" : "Keep";

  return (
    <AdminConfirmDialog
      action={keepPageAction}
      confirmLabel={label}
      description="The page stays as it is, and these reports leave the queue."
      title={isDown ? `Leave ${name}'s page down?` : `Keep ${name}'s page?`}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          {label}
        </Button>
      }
    >
      <input name="id" type="hidden" value={target.id} />
      <input name="kind" type="hidden" value={target.kind} />
    </AdminConfirmDialog>
  );
}

export function TakeDownButton({ name, personId }: { name: string; personId: string }) {
  return (
    <AdminConfirmDialog
      action={takeDownPageAction}
      confirmLabel="Take it down"
      description="Only they can see it from now on, with your reason. Its pictures are deleted for good."
      destructive
      title={`Take ${name}'s page down?`}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          Take down
        </Button>
      }
    >
      <input name="personId" type="hidden" value={personId} />
      <NativeSelect aria-label="Reason" className="w-full" defaultValue="" name="reason" required>
        <NativeSelectOption disabled value="">
          Reason
        </NativeSelectOption>
        {Object.entries(REPORT_REASONS).map(([value, label]) => (
          <NativeSelectOption key={value} value={value}>
            {label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </AdminConfirmDialog>
  );
}

export function RestoreButton({ name, personId }: { name: string; personId: string }) {
  return (
    <AdminConfirmDialog
      action={restorePageAction}
      confirmLabel="Put it back"
      description="Everyone can read it again, without the pictures it had."
      title={`Put ${name}'s page back?`}
      trigger={
        <Button className={ROW_BUTTON_CLASS} size="sm" variant="outline">
          Put it back
        </Button>
      }
    >
      <input name="personId" type="hidden" value={personId} />
    </AdminConfirmDialog>
  );
}
