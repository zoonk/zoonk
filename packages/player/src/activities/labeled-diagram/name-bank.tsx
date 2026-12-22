"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { GripVertical } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { useActivityDraggable } from "../_components/activity-drag-drop";

const CHIP_CLASS =
  "flex min-h-11 items-center gap-1.5 rounded-lg border bg-background ps-2.5 pe-3.5 text-sm font-medium in-data-held:border-viz-accent in-data-held:ring-1 in-data-held:ring-viz-accent in-data-held:ring-inset";

/**
 * A name left over once the board is checked: quiet text without a handle, as wide as
 * its chip was (the handle and its gap split between both sides), so nothing around it moves.
 */
const LEFT_OVER_CLASS =
  "flex min-h-11 items-center rounded-lg bg-muted border border-transparent px-[calc((--spacing(2.5)+--spacing(3.5)+--spacing(4)+--spacing(1.5))/2)] text-sm font-medium text-muted-foreground";

function NameChipFace({ isLifted, name }: { isLifted: boolean; name: string }) {
  return (
    <span className={cn(CHIP_CLASS, isLifted && "-rotate-3 shadow-lg")}>
      <GripVertical aria-hidden="true" className="text-muted-foreground size-4" />
      {name}
    </span>
  );
}

function NameChip({
  activeNumber,
  name,
  onPlace,
}: {
  activeNumber: number | null;
  name: string;
  onPlace: () => void;
}) {
  const t = useExtracted();

  const { dragProps, isClickAfterDrag, isDragging } = useActivityDraggable({ id: name });
  const isDisabled = activeNumber === null;

  return (
    <button
      {...dragProps}
      aria-disabled={isDisabled}
      aria-label={
        isDisabled ? name : t("Put {name} on spot {number}", { name, number: String(activeNumber) })
      }
      className={cn(
        "focus-visible:ring-ring/50 touch-manipulation rounded-lg outline-none select-none focus-visible:ring-[3px]",
        isDisabled ? "opacity-60" : "hover:[&>span]:bg-accent cursor-grab active:cursor-grabbing",
        isDragging && "relative z-10",
      )}
      onClick={() => {
        if (!isDisabled && !isClickAfterDrag()) {
          onPlace();
        }
      }}
      type="button"
    >
      <NameChipFace isLifted={isDragging} name={name} />
    </button>
  );
}

export function NameBank({
  activeNumber,
  isLocked,
  names,
  onPlace,
}: {
  activeNumber: number | null;
  /** Checked, the names left over stay where they were, so the spots under them hold still. */
  isLocked: boolean;
  names: readonly string[];
  onPlace: (name: string) => void;
}) {
  const t = useExtracted();
  const listRef = useRef<HTMLUListElement>(null);

  if (names.length === 0) {
    return null;
  }

  function place(name: string, index: number) {
    const chips = listRef.current?.querySelectorAll("button");
    const hadFocus = listRef.current?.contains(document.activeElement) ?? false;

    if (hadFocus) {
      (chips?.[index + 1] ?? chips?.[index - 1])?.focus();
    }

    onPlace(name);
  }

  return (
    <ul
      aria-label={isLocked ? t("Names left over") : t("Names")}
      className="flex flex-wrap gap-2"
      inert={isLocked}
      ref={listRef}
    >
      {names.map((name, index) => (
        <li key={name}>
          {isLocked ? (
            <span className={LEFT_OVER_CLASS}>{name}</span>
          ) : (
            <NameChip activeNumber={activeNumber} name={name} onPlace={() => place(name, index)} />
          )}
        </li>
      ))}
    </ul>
  );
}
