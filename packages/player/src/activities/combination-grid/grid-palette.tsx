"use client";

import { ShortcutKbd } from "@zoonk/ui/components/kbd";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { usePlayerInteractionState } from "../../player-context";
import { ACTIVITY_BOX_CLASS, ACTIVITY_HELD_CLASS } from "../_components/activity-canvas";
import { ActivityCheckQuestion } from "../_components/activity-check-question";
import { useCanvasNumberKeys } from "../_utils/canvas-question";
import { type GridCell, type GridFields } from "./grid-model";
import { CellValue, type GridTraits, Trait } from "./grid-parts";

export function GridPalette({
  activeCell,
  rule,
  isLocked,
  onPick,
  options,
  traits,
}: {
  activeCell: GridCell | null;
  rule: GridFields["rule"];
  /** Checked, the values stay where they were with nothing to press, so the page under them holds still. */
  isLocked: boolean;
  onPick: (value: string) => void;
  options: readonly string[];
  traits: GridTraits;
}) {
  const t = useExtracted();
  const questionId = useId();
  const isAllele = rule === "alleles";
  const isDisabled = isLocked || activeCell === null;
  const interaction = usePlayerInteractionState();

  useCanvasNumberKeys(!isDisabled);

  useNumberKeys({
    count: options.length,
    enabled: !isDisabled && interaction !== "paused",
    onPick: (index) => {
      const option = options[index];

      if (option === undefined) {
        return false;
      }

      onPick(option);
    },
  });

  return (
    <div className="flex flex-col gap-2">
      {/* Checked, it keeps the words it had, unseen, so the values under it hold still. */}
      <ActivityCheckQuestion className={cn(isLocked && "invisible")} id={questionId}>
        {activeCell === null
          ? t("Every square is filled. Choose one to change it.")
          : t("What goes in the highlighted square?")}
      </ActivityCheckQuestion>
      {activeCell && (
        <div aria-live="polite" className={cn("text-base font-semibold", isLocked && "invisible")}>
          {activeCell.row} {rule === "sum" ? "+" : "×"} {activeCell.column}
        </div>
      )}

      <div
        aria-labelledby={isLocked ? undefined : questionId}
        className={cn(
          "grid gap-2",
          activeCell === null && "hidden",
          isAllele
            ? "grid-cols-[repeat(auto-fit,minmax(min(100%,4.25rem),1fr))]"
            : "grid-cols-[repeat(auto-fit,minmax(min(100%,3.5rem),1fr))]",
        )}
        inert={isLocked}
        role="group"
      >
        {options.map((option, index) => (
          <button
            aria-disabled={isDisabled}
            aria-keyshortcuts={isDisabled ? undefined : shortcutKeys("pick", index)}
            className={cn(
              ACTIVITY_BOX_CLASS,
              ACTIVITY_HELD_CLASS,
              "focus-visible:ring-ring/50 flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 py-1 outline-none select-none focus-visible:ring-[3px]",
              isDisabled ? "opacity-60" : "hover:bg-accent",
            )}
            key={option}
            onClick={() => {
              if (!isDisabled) {
                onPick(option);
              }
            }}
            type="button"
          >
            <CellValue className="text-base" isAllele={isAllele} value={option} />
            <Trait traits={traits} value={option} />
            <ShortcutKbd
              className={cn("shrink-0", isDisabled && "invisible")}
              index={index}
              shortcut="pick"
            />
          </button>
        ))}
      </div>
    </div>
  );
}
