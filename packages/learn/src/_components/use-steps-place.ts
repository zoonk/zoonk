"use client";

import { useState } from "react";
import { getStepMoves } from "../_utils/step-moves";
import { type StepsItem } from "./steps";

/** Where the learner is: a step, and inside it one of its own steps while they're open. */
type Place = { index: number; inner: number | null };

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
  startAtEnd,
}: {
  asideShown: boolean;
  items: readonly StepsItem[];
  startAtEnd: boolean;
}) {
  const [place, setPlace] = useState<Place>({
    index: startAtEnd ? items.length - 1 : 0,
    inner: null,
  });

  const [leftFrom, setLeftFrom] = useState<Record<string, number>>({});
  const current = getCurrent(items, Math.min(place.index, items.length - 1), asideShown);

  const item = items[current];
  const innerSteps = item?.inner?.steps ?? [];
  const inner = place.inner === null ? null : Math.min(place.inner, innerSteps.length - 1);
  const shown = innerSteps[inner ?? -1] ?? item;
  const phone = getStepMoves({ current, steps: items, wide: false });
  const wide = getStepMoves({ current, steps: items, wide: true });
  const innerLast = inner === null || inner === innerSteps.length - 1;
  const own = { position: inner ?? 0, total: innerSteps.length };

  // The width is known by the time a key or a tap moves a step.
  const moveOuter = (to: "back" | "next") => {
    const target = (asideShown ? wide : phone)[to];

    if (target === -1) {
      return false;
    }

    const into = to === "back" ? leftFrom[items[target]?.id ?? ""] : undefined;
    setPlace({ index: target, inner: into ?? null });
  };

  const next = () => {
    if (inner !== null && !innerLast) {
      setPlace({ index: current, inner: inner + 1 });
      return;
    }

    if (item) {
      const { [item.id]: _left, ...others } = leftFrom;
      setLeftFrom(inner === null ? others : { ...others, [item.id]: inner });
    }

    moveOuter("next");
  };

  const back = () => {
    if (inner === null) {
      return moveOuter("back");
    }

    setPlace({ index: current, inner: inner > 0 ? inner - 1 : null });
  };

  const goTo = (id: string) => {
    const ownIndex = innerSteps.findIndex((step) => step.id === id);
    const index = items.findIndex((step) => step.id === id);

    if (ownIndex !== -1) {
      setPlace({ index: current, inner: ownIndex });
    } else if (index !== -1) {
      setPlace({ index, inner: null });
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
    open: () => setPlace({ index: current, inner: 0 }),
    opens: inner === null && innerSteps.length > 0,
    phone,
    shown,
    shownKey: inner === null ? (item?.id ?? "") : `${item?.id}/${shown?.id}`,
    wide,
  };
}
