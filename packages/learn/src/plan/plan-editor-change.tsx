"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { DrawerFooter } from "@zoonk/ui/components/drawer";
import { SlidersHorizontalIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlanChangeSummary } from "./plan-change-applied";
import { useEditorChange } from "./plan-editor-change-context";
import { UndoRefusedNote } from "./undo-refused-note";
import { useUndoChange } from "./use-undo-change";

function EditorChangeNote({ change }: { change: PathChangeView }) {
  const t = useExtracted();
  const { isPending, refused, undo } = useUndoChange({ change });

  return (
    <PlanChangeSummary change={change} icon={SlidersHorizontalIcon}>
      {refused && <UndoRefusedNote className="mt-1.5" />}
      {change.canUndo && !refused && (
        <Button
          busy={isPending}
          className="mt-1.5 self-start"
          icon={<Undo2Icon aria-hidden="true" />}
          onClick={undo}
          size="sm"
          variant="outline"
        >
          {t("Undo")}
        </Button>
      )}
    </PlanChangeSummary>
  );
}

/**
 * What the editor's last change did, with its Undo, at the foot of the sheet or the side panel:
 * under what the learner just tapped, so it moves nothing there when it comes.
 */
export function PlanEditorChange({ placement }: { placement: "foot" | "panel" }) {
  const t = useExtracted();
  const latest = useEditorChange();

  if (!latest) {
    return null;
  }

  const note = latest.undone ? (
    <p className="font-medium" role="status">
      {t("Undone. Your plan is back as it was.")}
    </p>
  ) : (
    <EditorChangeNote change={latest.change} key={latest.change.id} />
  );

  if (placement === "foot") {
    return <DrawerFooter className="border-t" note={note} />;
  }

  return <div className="flex flex-col gap-3 border-t px-6 pt-4 pb-6">{note}</div>;
}
