"use client";

import { FeedbackLine } from "@zoonk/learn/_components/feedback-line";
import { RevealWhenShown } from "@zoonk/learn/_components/reveal-when-shown";
import { cn } from "@zoonk/ui/lib/utils";
import { Check, X } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_HELD_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";
import { useActivityDropTarget } from "../_components/activity-drag-drop";
import { type DiagramSlot } from "./labeled-diagram-model";
import { SpotNumber, type SpotState } from "./spot-number";

const SLOT_CLASS =
  "flex min-h-11 w-full items-center gap-[12px] rounded-xl border px-[10px] py-1.5 text-left text-sm wrap-break-word @max-[12rem]:gap-1 @max-[12rem]:px-1";

function slotState({ isActive, name }: { isActive: boolean; name: string | undefined }): SpotState {
  if (isActive) {
    return "active";
  }

  return name ? "filled" : "empty";
}

function SpotPlace({ isEmpty, number }: { isEmpty: boolean; number: string }) {
  const t = useExtracted();

  return (
    <span className="sr-only">
      {isEmpty ? t("Spot {number}: empty", { number }) : t("Spot {number}:", { number })}
    </span>
  );
}

function SlotButton({
  isActive,
  name,
  onSelect,
  slot,
}: {
  isActive: boolean;
  name: string | undefined;
  onSelect: () => void;
  slot: DiagramSlot;
}) {
  const t = useExtracted();
  const { dropRef, isOver } = useActivityDropTarget({ id: `slot:${slot.key}` });
  const number = String(slot.number);

  return (
    <button
      aria-pressed={isActive}
      className={cn(
        SLOT_CLASS,
        "focus-visible:ring-ring/50 outline-none select-none focus-visible:ring-[3px] motion-safe:transition-[border-color,box-shadow,background-color]",
        ACTIVITY_HELD_CLASS,
        !name && !isActive && "border-dashed",
        name && "bg-background hover:bg-accent",
        (isActive || isOver) && cn(ACTIVITY_LINE_CLASS.active, "bg-viz-accent-soft/40"),
      )}
      onClick={onSelect}
      ref={dropRef}
      type="button"
    >
      <SpotPlace isEmpty={!name && !isActive} number={number} />
      <SpotNumber number={slot.number} state={slotState({ isActive, name })} />

      {name ? (
        <>
          <span className="min-w-0 flex-1 font-medium wrap-break-word">{name}</span>
          <X aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
        </>
      ) : (
        <span className="text-muted-foreground">{isActive ? t("Pick a name") : null}</span>
      )}
    </button>
  );
}

/**
 * A spot once checked, the size it had as a button: the learner's wrong name struck through beside
 * the right one, or above it when the two don't fit on one line.
 */
function CheckedSlot({ name, slot }: { name: string | undefined; slot: DiagramSlot }) {
  const isRight = name === slot.label;

  return (
    <p
      className={cn(
        SLOT_CLASS,
        isRight
          ? cn(ACTIVITY_LINE_CLASS.right, "bg-success/10")
          : cn(ACTIVITY_LINE_CLASS.wrong, "bg-destructive/10 in-data-arrives:animate-dip"),
      )}
    >
      <SpotNumber number={slot.number} state={isRight ? "correct" : "incorrect"} />

      <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-2">
        {!isRight && name && (
          <span className="text-muted-foreground min-w-0 line-through">
            <FeedbackLine kind="yourAnswer">{name}</FeedbackLine>
          </span>
        )}

        <span className={cn("min-w-0 font-medium", !isRight && "text-success-text")}>
          {isRight ? slot.label : <FeedbackLine kind="correctAnswer">{slot.label}</FeedbackLine>}
        </span>
      </span>

      {isRight && (
        <Check
          aria-hidden="true"
          className="text-success-text in-data-arrives:animate-draw size-4 shrink-0 [--draw-from:-24]"
        />
      )}
    </p>
  );
}

export function DiagramSlots({
  activeKey,
  isChecked,
  onSelect,
  placements,
  slots,
}: {
  activeKey: string | null;
  isChecked: boolean;
  onSelect: (key: string) => void;
  placements: Readonly<Record<string, string>>;
  slots: readonly DiagramSlot[];
}) {
  const t = useExtracted();

  const list = (
    <ol aria-label={t("Spots to label")} className="@container flex flex-col gap-2">
      {slots.map((slot) => (
        <li key={slot.key}>
          {isChecked ? (
            <CheckedSlot name={placements[slot.key]} slot={slot} />
          ) : (
            <SlotButton
              isActive={activeKey === slot.key}
              name={placements[slot.key]}
              onSelect={() => onSelect(slot.key)}
              slot={slot}
            />
          )}
        </li>
      ))}
    </ol>
  );

  if (!isChecked) {
    return list;
  }

  return (
    <div>
      {list}
      <RevealWhenShown />
    </div>
  );
}
