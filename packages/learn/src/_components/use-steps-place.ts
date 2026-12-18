"use client";

import { useState } from "react";
import { getStepMoves } from "../_utils/step-moves";
import { type StepsItem } from "./steps";

/**
 * Where the learner is, by id: a step, one of its own steps while they're open, and for each step
 * whose own steps were walked, the one they left it from.
 */
export type StepsPlace = {
  id: string;
  inner: string | null;
  leftFrom: Readonly<Record<string, string>>;
};

/** A place kept by whatever outlives the steps, so steps drawn again open where they were left. */
export type KeptStepsPlace = { keep: (place: StepsPlace) => void; place: StepsPlace | null };

/** With the aside shown, a step drawn beside the steps leaves the step before it on screen. */
function getCurrent(items: readonly StepsItem[], reached: number, asideShown: boolean): number {
  return asideShown && items[reached]?.beside
    ? Math.max(
        items.findLastIndex((step, position) => position < reached && !step.beside),
        0,
      )
    : reached;
}

/**
 * Which step shows and how Continue, Back and a jump move: through the steps, and into and out of
 * a step's own steps, which have their own dots. Back from the step after one whose own steps were
 * walked goes back into the last of them, so it retraces the way the learner came.
 */
export function useStepsPlace({
  asideShown,
  items,
  kept,
  startAtEnd,
}: {
  asideShown: boolean;
  items: readonly StepsItem[];
  kept?: KeptStepsPlace;
  startAtEnd: boolean;
}) {
  const [place, setPlace] = useState<StepsPlace>(
    () =>
      kept?.place ?? {
        id: (startAtEnd ? items.at(-1) : items[0])?.id ?? "",
        inner: null,
        leftFrom: {},
      },
  );

  const moveTo = (next: StepsPlace) => {
    setPlace(next);
    kept?.keep(next);
  };

  const found = items.findIndex((step) => step.id === place.id);
  const opening = startAtEnd ? items.length - 1 : 0;
  const reached = found === -1 ? opening : found;
  const current = getCurrent(items, reached, asideShown);

  const item = items[current];
  const innerSteps = item?.inner?.steps ?? [];
  const innerFound = innerSteps.findIndex((step) => step.id === place.inner);
  const inner = place.inner === null || innerFound === -1 ? null : innerFound;
  const shown = innerSteps[inner ?? -1] ?? item;
  const phone = getStepMoves({ current, steps: items, wide: false });
  const wide = getStepMoves({ current, steps: items, wide: true });
  const innerLast = inner === null || inner === innerSteps.length - 1;
  const own = { position: inner ?? 0, total: innerSteps.length };
  const here = item?.id ?? "";

  const moveInner = (position: number | null) =>
    moveTo({ ...place, id: here, inner: innerSteps[position ?? -1]?.id ?? null });

  // The width is known by the time a key or a tap moves a step.
  const moveOuter = (to: "back" | "next", leftFrom = place.leftFrom) => {
    const target = items[(asideShown ? wide : phone)[to]];

    if (!target) {
      return false;
    }

    moveTo({
      id: target.id,
      inner: to === "back" ? (leftFrom[target.id] ?? null) : null,
      leftFrom,
    });
  };

  const next = () => {
    if (inner !== null && !innerLast) {
      moveInner(inner + 1);
      return;
    }

    const { [here]: _left, ...others } = place.leftFrom;
    const leftAt = innerSteps[inner ?? -1]?.id;
    moveOuter("next", leftAt ? { ...others, [here]: leftAt } : others);
  };

  const back = () => {
    if (inner === null) {
      return moveOuter("back");
    }

    moveInner(inner > 0 ? inner - 1 : null);
  };

  const goTo = (id: string) => {
    if (innerSteps.some((step) => step.id === id)) {
      moveTo({ ...place, id: here, inner: id });
    } else if (items.some((step) => step.id === id)) {
      moveTo({ ...place, id, inner: null });
    }
  };

  return {
    back,
    dots:
      inner === null
        ? { phone, split: items.some((step) => step.beside), wide }
        : { phone: own, split: false, wide: own },
    goTo,
    inner,
    isLastHere: phone.next === -1 && innerLast,
    isLastWide: wide.next === -1 && innerLast,
    item,
    next,
    open: () => moveInner(0),
    opens: inner === null && innerSteps.length > 0,
    phone,
    shown,
    shownKey: inner === null ? here : `${here}/${shown?.id}`,
    wide,
  };
}
