"use client";

import { SharedTricksterFace } from "@zoonk/ui/components/shared-trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { KindIcon } from "../_components/kind-tile";
import { RoadCloserMark, StageDisc, WIDE_NUMBER } from "../_components/road-marks";
import { type StagePlace, type StageRow } from "./stage-rows";

/** Every disc of the list takes the marks' column. */
const ROW_DISC_SIZE = 2.25;

const LINE_COLOR = {
  ahead: "var(--surface-3)",
  behind: "var(--success)",
  here: "linear-gradient(var(--success) 50%, var(--surface-3) 50%)",
} as const;

/** The road from the row above to the row below, blue up to where the learner stands. */
export function Line({
  isFirst = false,
  isLast = false,
  look,
}: {
  isFirst?: boolean;
  isLast?: boolean;
  look: keyof typeof LINE_COLOR;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-0 mx-auto w-[3px] forced-color-adjust-none",
        isFirst && "top-1/2",
        isLast && "bottom-1/2",
      )}
      style={{ background: LINE_COLOR[look] }}
    />
  );
}

/** Neighbors that share a name, as one long place on the road from the first to the last. */
function RunDisc({ first, isDone, last }: { first: number; isDone: boolean; last: number }) {
  return (
    <span
      className={cn(
        "relative my-2.5 grid min-h-18 w-9 place-items-center content-between rounded-full py-2 font-semibold tabular-nums forced-colors:border",
        isDone
          ? "bg-success text-background"
          : "bg-background ring-foreground/30 contrast-more:ring-foreground ring-1 ring-inset",
        last < WIDE_NUMBER ? "text-compact" : "text-xs tracking-tight",
      )}
      data-slot="list-row-leading"
    >
      <span>{first}</span>
      {isDone ? (
        <CheckIcon className="size-4" />
      ) : (
        <span className="bg-foreground/20 h-3 w-[3px] rounded-full" />
      )}
      <span>{last}</span>
    </span>
  );
}

export function StageMark({ isHere, stage }: { isHere: boolean; stage: StageRow }) {
  if (stage.lastNumber > stage.number) {
    return <RunDisc first={stage.number} isDone={stage.state === "done"} last={stage.lastNumber} />;
  }

  const ahead = stage.state === "done" ? "done" : "ahead";

  return (
    <span className="relative grid text-base" data-slot="list-row-leading">
      {/* On a line of names every disc is one size, and the learner's stands out by its halo. */}
      <StageDisc look={isHere ? "now" : ahead} number={stage.number} size={ROW_DISC_SIZE} />
    </span>
  );
}

export function CloserMark({
  closer,
  isHere,
}: Pick<Extract<StagePlace, { kind: "closer" }>, "closer" | "isHere">) {
  if (isHere) {
    return (
      <span className="relative grid place-items-center text-xs" data-slot="list-row-leading">
        <RoadCloserMark closer={{ kind: closer.kind, state: "now" }} />
      </span>
    );
  }

  return (
    <span
      // An exam's plan has hundreds of faces, so the browser draws only the ones near the screen.
      // Nothing is lost to a screen reader: the mark is hidden from it, and its size is fixed.
      className="bg-background relative grid size-9 place-items-center rounded-full [content-visibility:auto]"
      data-slot="list-row-leading"
    >
      {closer.kind === "trickster" ? (
        <SharedTricksterFace className="size-7" />
      ) : (
        <KindIcon className="size-5" kind="conversation" />
      )}
    </span>
  );
}
