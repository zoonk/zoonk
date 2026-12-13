"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { SlidersHorizontalIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StatusRegion } from "../_components/status-region";
import { RequestScope } from "./layout-shared";
import { PlanChangeSummary } from "./plan-change-applied";
import { useEditorChange } from "./plan-editor-change-context";
import { UndoRefusedNote } from "./undo-refused-note";
import { usePlanChangeSentence } from "./use-change-sentence";
import { useUndoChange } from "./use-undo-change";

function EditorUndo({ change }: { change: PathChangeView }) {
  const t = useExtracted();
  const sentence = usePlanChangeSentence();
  const { isPending, refused, undo } = useUndoChange({ change });

  if (refused) {
    return <UndoRefusedNote className="basis-full" />;
  }

  return (
    <Button
      aria-description={sentence(change)}
      busy={isPending}
      className="-my-1"
      icon={<Undo2Icon aria-hidden="true" />}
      onClick={undo}
      size="sm"
      variant="outline"
    >
      {t("Undo")}
    </Button>
  );
}

export function EditorHeading({ children }: { children: React.ReactNode }) {
  const latest = useEditorChange();

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      {children}
      {latest && !latest.undone && latest.change.canUndo && (
        <RequestScope name="change">
          <EditorUndo change={latest.change} key={latest.change.id} />
        </RequestScope>
      )}
    </div>
  );
}

export function PlanEditorChange() {
  const t = useExtracted();
  const latest = useEditorChange();

  return (
    <StatusRegion>
      {latest && (
        <div className="border-t px-6 pt-4 pb-6">
          {latest.undone ? (
            <p className="font-medium">{t("Undone. Your plan is back as it was.")}</p>
          ) : (
            <PlanChangeSummary change={latest.change} icon={SlidersHorizontalIcon} />
          )}
        </div>
      )}
    </StatusRegion>
  );
}
