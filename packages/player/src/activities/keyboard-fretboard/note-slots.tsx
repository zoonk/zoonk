"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ACTIVITY_EMPTY_CLASS, ACTIVITY_LINE_CLASS } from "../_components/activity-canvas";

type SlotMark = "right" | "wrong" | null;

const OCTAVE = 12;

/** Whether a place holds the tune's note, in any octave. */
export function markSlot(note: number | null | undefined, target: number | undefined): SlotMark {
  return note !== null && note !== undefined && note % OCTAVE === target ? "right" : "wrong";
}

const MARK_ICON = { right: CheckIcon, wrong: XIcon };

/**
 * The notes of a tune, in order: as many places as it has, filled as the learner plays. Pressing a
 * note takes it out, and the next one played goes there.
 */
export function NoteSlots({
  count,
  disabled,
  markOf,
  nameOf,
  notes,
  onRemove,
}: {
  count: number;
  disabled: boolean;
  markOf: (index: number) => SlotMark;
  nameOf: (note: number) => { shown: string; spoken: string };
  notes: readonly (number | null)[];
  onRemove: (index: number) => void;
}) {
  const t = useExtracted();

  return (
    <ol aria-label={t("Your notes")} className="flex flex-wrap justify-center gap-1.5">
      {Array.from({ length: count }, (_, index) => {
        const note = notes[index] ?? null;
        const mark = markOf(index);
        const Icon = mark && MARK_ICON[mark];

        return (
          // oxlint-disable-next-line react/no-array-index-key -- A place in the tune is its order.
          <li key={index}>
            {note === null ? (
              <span
                aria-label={t("Empty")}
                className={cn(ACTIVITY_EMPTY_CLASS, "block h-11 w-12 rounded-xl border")}
                role="img"
              />
            ) : (
              <Button
                aria-label={t("Take out {note}", { note: nameOf(note).spoken })}
                className={cn(
                  "h-11 w-12 gap-1 px-0",
                  mark && ACTIVITY_LINE_CLASS[mark],
                  "disabled:opacity-100",
                )}
                disabled={disabled}
                onClick={() => onRemove(index)}
                variant="outline"
              >
                {nameOf(note).shown}
                {Icon && <Icon aria-hidden="true" className="size-3" />}
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );
}
