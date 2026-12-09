"use client";

import { type PathChangeView } from "@zoonk/core/plans/plan-path-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { type LucideIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterButton } from "../_components/enter-button";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { UndoRefusedNote } from "./undo-refused-note";
import { usePlanChangeSentence } from "./use-change-sentence";
import { useUndoChange } from "./use-undo-change";

export function PlanChangeSummary({
  change,
  children,
  icon: Icon,
}: {
  change: PathChangeView;
  /** What follows the note on its text edge, such as Undo. */
  children?: React.ReactNode;
  icon: LucideIcon;
}) {
  const t = useExtracted();
  const sentence = usePlanChangeSentence();
  // A choice that sets back what the latest change set is its Undo (see `changeGoalPlan`).
  const undone = change.status === "undone";

  return (
    <div className="flex items-start gap-3" role="status">
      <span aria-hidden="true" className="flex h-6 shrink-0 items-center">
        <Icon className="text-muted-foreground size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-medium">
          {undone ? t("Undone. Your plan is back as it was.") : sentence(change)}
        </p>
        {!undone && <PlanEffectDiff effect={change.effect} />}
        {children}
      </div>
    </div>
  );
}

export function PlanChangeApplied({
  change,
  icon,
  onDone,
}: {
  change: PathChangeView;
  icon: LucideIcon;
  onDone: () => void;
}) {
  const t = useExtracted();
  const { isPending, refused, undo } = useUndoChange({ change, onUndone: onDone });

  return (
    <>
      <DrawerContent className="flex flex-col gap-3 pt-2">
        <PlanChangeSummary change={change} icon={icon} />
      </DrawerContent>

      <DrawerFooter note={refused && <UndoRefusedNote />}>
        {change.canUndo && !refused && (
          <Button
            busy={isPending}
            icon={<Undo2Icon aria-hidden="true" />}
            onClick={undo}
            size="lg"
            variant="outline"
          >
            {t("Undo")}
          </Button>
        )}
        <EnterButton onClick={onDone} size="lg">
          {t({
            description:
              "[button] Finishes an interaction, dismisses a screen, or returns from a result.",
            message: "Done",
          })}
        </EnterButton>
      </DrawerFooter>
    </>
  );
}
