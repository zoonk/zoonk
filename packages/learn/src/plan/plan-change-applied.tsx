"use client";

import { type PlanChangeView } from "@zoonk/core/plans/plan-view-contract";
import { Button } from "@zoonk/ui/components/button";
import { DrawerContent, DrawerFooter } from "@zoonk/ui/components/drawer";
import { type LucideIcon, Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EnterButton } from "../_components/enter-button";
import { PlanEffectDiff } from "../plan-diff/plan-effect-diff";
import { usePlanScreen } from "./plan-context";
import { useAppliedLine, usePlanChangeSentence, usePlanDateKind } from "./use-change-sentence";
import { useUndoChange } from "./use-undo-change";

export function PlanChangeSummary({
  change,
  children,
  icon: Icon,
}: {
  change: PlanChangeView;
  /** What follows the note on its text edge, such as Undo. */
  children?: React.ReactNode;
  icon: LucideIcon;
}) {
  const t = useExtracted();
  const sentence = usePlanChangeSentence();
  const appliedLine = useAppliedLine();
  const dateKind = usePlanDateKind();
  const { plan } = usePlanScreen();
  // A choice that sets back what the latest change set is its Undo (see `changeGoalPlan`).
  const undone = change.status === "undone";
  const byDate = plan.schedule.targetDate !== null && !plan.schedule.fullCourse;
  const applied = appliedLine(change.todaySession, change.effect);

  return (
    <div className="flex items-start gap-3" role="status">
      <span aria-hidden="true" className="flex h-6 shrink-0 items-center">
        <Icon className="text-muted-foreground size-4" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <p className="font-medium">
          {undone ? t("Undone. Your plan is back as it was.") : sentence(change)}
        </p>
        {!undone && <PlanEffectDiff byDate={byDate} dateKind={dateKind} effect={change.effect} />}
        {!undone && applied && <p className="text-muted-foreground text-sm">{applied}</p>}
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
  change: PlanChangeView;
  icon: LucideIcon;
  onDone: () => void;
}) {
  const t = useExtracted();
  const { isPending, undo } = useUndoChange({ change, onUndone: onDone });

  return (
    <>
      <DrawerContent className="flex flex-col gap-3 pt-2">
        <PlanChangeSummary change={change} icon={icon} />
      </DrawerContent>

      <DrawerFooter>
        {change.canUndo && (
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
