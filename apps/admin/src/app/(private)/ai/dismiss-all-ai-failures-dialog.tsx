"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { type GenerationWorkflow } from "@/data/ai/get-generation-failures";
import { formatCount } from "@/lib/format";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon } from "lucide-react";
import { dismissAllGenerationFailuresAction } from "./_actions/dismiss-generation-failures";

/** For a batch that failed for one cause staff already looked at, such as a model that was down. */
export function DismissAllAiFailuresDialog({
  count,
  shownAt,
  workflow,
}: {
  count: number;
  /** When the list was read: a run that failed after it, which staff haven't seen, stays. */
  shownAt: string;
  workflow: GenerationWorkflow | undefined;
}) {
  return (
    <AdminConfirmDialog
      action={dismissAllGenerationFailuresAction}
      confirmLabel="Dismiss"
      description="They leave this list and Home's alert. Anything that fails again shows here again."
      title={`Dismiss ${formatCount(count, "failed or stuck run")}?`}
      trigger={
        <Button
          className={ROW_BUTTON_CLASS}
          icon={<CheckIcon aria-hidden="true" />}
          size="sm"
          variant="outline"
        >
          Dismiss all {count.toLocaleString("en")}
        </Button>
      }
    >
      <input name="shownAt" type="hidden" value={shownAt} />
      {workflow ? <input name="workflow" type="hidden" value={workflow} /> : null}
    </AdminConfirmDialog>
  );
}
