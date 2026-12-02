"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { RepeatIcon } from "lucide-react";
import { useId } from "react";
import { type DayStep } from "../session/session-types";
import { useRemedialLine } from "../session/use-block-copy";

export type BackAgain = { id: string; words: string };

export function useBackAgain(block: DayStep): BackAgain | null {
  const id = useId();
  const words = useRemedialLine()(block);

  return words ? { id, words } : null;
}

/** Why a lesson is back on the day, drawn beside its title; its words are the mark's name. */
export function BackAgainMark({ isNext, reason }: { isNext: boolean; reason: BackAgain }) {
  return (
    <span
      aria-label={reason.words}
      className={cn(
        "text-muted-foreground ms-1.5 inline-flex align-middle",
        isNext ? "-mt-0.5" : "-mt-px",
      )}
      data-slot="today-row-back-again"
      id={reason.id}
      role="img"
      title={reason.words}
    >
      <RepeatIcon aria-hidden="true" className="size-4" />
    </span>
  );
}
