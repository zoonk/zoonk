"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { createContext, use } from "react";
import { type PathPhaseView } from "./path-phases";

/**
 * Where a row sits against the learner's place on the path: `walked` is behind it (the line blue
 * above and below), `place` is the place itself (blue above, gray below), `ahead` is still to come.
 */
export type RailState = "ahead" | "place" | "walked";

/**
 * The path drawn as one line through every row's mark, blue as far as the learner has come. A row
 * draws its own half above and half below the mark (`data-rail`), so a row that opens or folds
 * keeps the line whole; the first row has no half above and the last none below (`data-rail-edge`).
 */
export const RAIL_ROW_CLASS = cn(
  "relative",
  "before:bg-surface-3 after:bg-surface-3 before:absolute before:inset-s-[calc(var(--row-reach)+7px)] before:top-0 before:h-1/2 before:w-0.5 after:absolute after:inset-s-[calc(var(--row-reach)+7px)] after:bottom-0 after:h-1/2 after:w-0.5",
  "not-data-rail:before:hidden not-data-rail:after:hidden",
  "data-[rail=place]:before:bg-success data-[rail=walked]:before:bg-success data-[rail=walked]:after:bg-success",
  "data-[rail-edge=end]:after:hidden data-[rail-edge=start]:before:hidden",
);

/** The line beside a row that isn't a path row, such as a fold, so the path doesn't break there. */
export function RailLine({ state }: { state: RailState | null }) {
  if (!state) {
    return null;
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "absolute inset-y-0 inset-s-[7px] w-0.5",
        state === "walked" ? "bg-success" : "bg-surface-3",
      )}
      data-slot="rail-line"
    />
  );
}

export function railProps(state: RailState | null, edge?: "end" | "start") {
  return { "data-rail": state ?? undefined, "data-rail-edge": state ? edge : undefined };
}

/** A phase's node: a blue check once done, a blue ring while the learner is in it, a gray ring after. */
export function PhaseNode({ state }: { state: PathPhaseView["state"] }) {
  if (state === "done") {
    return (
      <span
        aria-hidden="true"
        className="bg-success text-background flex size-4 items-center justify-center rounded-full"
        data-slot="phase-node"
      >
        <CheckIcon className="size-3" strokeWidth={3} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        "bg-background size-3.5 rounded-full border-[2.5px]",
        state === "current" ? "border-success" : "border-surface-3",
      )}
      data-slot="phase-node"
    />
  );
}

/** The mark on the rail for a chapter still to come. */
export function ChapterNode() {
  return (
    <span
      aria-hidden="true"
      className="ring-background bg-surface-3 size-1.5 rounded-full ring-2"
      data-slot="chapter-node"
    />
  );
}

/** The phase that holds the learner's place: rows before it are walked, rows after it are ahead. */
export function findPlacePhase(
  phases: readonly Pick<PathPhaseView, "index" | "state">[],
): number | null {
  return phases.find((phase) => phase.state === "current")?.index ?? null;
}

/** Null outside a path drawn as a rail, whose rows draw no line. */
const RailContext = createContext<{ place: number | null } | null>(null);

export const RailProvider = RailContext.Provider;

/** Where a phase sits against the learner's place: before it, holding it, or after it. */
export function usePhaseRail(phase: Pick<PathPhaseView, "index" | "state">): RailState | null {
  const rail = use(RailContext);

  if (!rail) {
    return null;
  }

  if (phase.state === "done" || (rail.place !== null && phase.index < rail.place)) {
    return "walked";
  }

  return phase.index === rail.place ? "place" : "ahead";
}

/**
 * A chapter's row on the rail, from its phase's. In the phase that holds the learner's place the line
 * is blue up to the current chapter, so one finished out of order further on sits on the line ahead.
 */
export function getChapterRail({
  chapters,
  index,
  phaseRail,
}: {
  chapters: readonly { state: "current" | "done" | "upcoming" }[];
  index: number;
  phaseRail: RailState | null;
}): RailState | null {
  if (phaseRail !== "place") {
    return phaseRail;
  }

  const place = chapters.findIndex((chapter) => chapter.state === "current");

  if (index === place) {
    return "place";
  }

  return place === -1 || index < place ? "walked" : "ahead";
}
