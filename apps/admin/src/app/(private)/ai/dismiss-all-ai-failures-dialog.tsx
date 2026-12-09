"use client";

import { AdminConfirmDialog } from "@/components/admin-confirm-dialog";
import { type GenerationWorkflow } from "@/data/ai/get-generation-failures";
import { formatCount } from "@/lib/format";
import { Button } from "@zoonk/ui/components/button";
import { CheckIcon } from "lucide-react";
import { dismissGenerationFailuresAction } from "./_actions/dismiss-generation-failures";

/** For a batch that failed for one cause staff already looked at, such as a model that was down. */
export function DismissAllAiFailuresDialog({
  count,
  workflow,
}: {
  count: number;
  workflow: GenerationWorkflow | undefined;
}) {
  return (
    <AdminConfirmDialog
      action={dismissGenerationFailuresAction}
      confirmLabel="Dismiss"
      description="They leave this list and Home's alert. Anything that fails again shows here again."
      title={`Dismiss ${formatCount(count, "failed or stuck run")}?`}
      trigger={
        <Button icon={<CheckIcon aria-hidden="true" />} size="sm" variant="outline">
          Dismiss all
        </Button>
      }
    >
      {workflow ? <input name="workflow" type="hidden" value={workflow} /> : null}
    </AdminConfirmDialog>
  );
}
