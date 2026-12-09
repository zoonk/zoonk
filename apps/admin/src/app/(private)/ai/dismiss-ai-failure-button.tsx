import { AdminActionSubmitButton } from "@/components/admin-action-submit-button";
import { type GenerationWorkflow } from "@/data/ai/get-generation-failures";
import { ROW_BUTTON_CLASS } from "@/lib/row-button-class";
import { CheckIcon } from "lucide-react";
import { dismissGenerationFailuresAction } from "./_actions/dismiss-generation-failures";

/**
 * Takes one failed or stuck AI run off the failures list and Home's alert once staff looked at it.
 * Nothing to retry here: library work is written again when a learner next needs it, and only the
 * learner can ask a buddy question again.
 */
export function DismissAiFailureButton({
  label = "Dismiss",
  run,
  size = "sm",
  targetId,
  workflow,
}: {
  /** Beside its record, "Dismiss"; on a record's own page, what it dismisses. */
  label?: string;
  run: string;
  size?: "bar" | "sm";
  targetId: string;
  workflow: GenerationWorkflow;
}) {
  return (
    <form action={dismissGenerationFailuresAction}>
      <input name="workflow" type="hidden" value={workflow} />
      <input name="targetId" type="hidden" value={targetId} />
      <input name="run" type="hidden" value={run} />
      <AdminActionSubmitButton
        className={size === "sm" ? ROW_BUTTON_CLASS : undefined}
        icon={<CheckIcon aria-hidden="true" />}
        size={size}
      >
        {label}
      </AdminActionSubmitButton>
    </form>
  );
}
