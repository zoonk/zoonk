"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { useState } from "react";
import { z } from "zod";
import { tabStorage } from "../_utils/device-storage";
import { useLearnAdapters } from "../learn-context";
import { BEATS, type BeatKey } from "./beats";

const placeSchema = z.object({
  beat: z.int().nonnegative(),
  /** `new` until the learner presses something in it, `told` once they reach its end. */
  state: z.enum(["new", "open", "skipped", "told"]),
});

type Place = z.infer<typeof placeSchema>;

const START: Place = { beat: 0, state: "new" };

function readPlace(kept: string | null): Place {
  return placeSchema.safeParse(kept && parseJsonOrNull(kept)).data ?? START;
}

export type Story = Pick<Place, "state"> & {
  beat: BeatKey;
  count: number;
  index: number;
  /** On its last beat: nothing of it is left to show. */
  isOver: boolean;
  /** From its first beat, for a learner who asks how it works. */
  open: () => void;
  /** Opens the next beat; the last one's ends the story. */
  press: () => void;
  skip: () => void;
};

/** The story of a goal's plan, kept in this tab, so leaving the screen and coming back finds its place. */
export function useStory({ goalId, kind }: Pick<GoalView, "kind"> & { goalId: string }): Story {
  const { analytics, routes } = useLearnAdapters();
  const storageKey = `zoonk:how-it-works:${goalId}`;

  const kept = useBrowserValue(
    () => tabStorage.get(storageKey),
    () => null,
  );

  const [moved, setMoved] = useState<Place | null>(null);
  const place = moved ?? readPlace(kept);
  // A company's site sells nothing, so nothing there speaks of subscribing.
  const keys = BEATS[kind].filter((key) => key !== "plus" || routes.upgrade);
  const index = Math.min(place.beat, keys.length - 1);
  const beat = keys[index] ?? BEATS[kind][0];
  const isOver = index === keys.length - 1;

  const keep = (next: Place) => {
    setMoved(next);
    tabStorage.set(storageKey, JSON.stringify(next));
  };

  const close = (state: "skipped" | "told") => {
    keep({ beat: index, state });

    analytics.track({
      name: "Onboarding Progressed",
      properties: {
        at: Date.now(),
        goal_id: goalId,
        stage: "how_it_works_closed",
        status: state,
        step: beat,
      },
    });
  };

  return {
    beat,
    count: keys.length,
    index,
    isOver,
    open: () => keep({ beat: 0, state: "open" }),
    press: () => (isOver ? close("told") : keep({ beat: index + 1, state: "open" })),
    skip: () => close("skipped"),
    state: place.state,
  };
}
