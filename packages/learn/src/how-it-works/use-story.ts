"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useLayoutEffect, useState } from "react";
import { z } from "zod";
import { tabStorage } from "../_utils/device-storage";
import { BEATS, type Beat, useBeatWords } from "./beats";

const placeSchema = z.object({
  beat: z.int().nonnegative(),
  /** The learner skipped the story or reached its end. */
  left: z.boolean(),
  turned: z.boolean(),
});

type Place = z.infer<typeof placeSchema>;

const START: Place = { beat: 0, left: false, turned: false };

export type Story = {
  beat: Beat;
  count: number;
  index: number;
  isLast: boolean;
  left: boolean;
  leave: () => void;
  /** Turns the beat, then opens the next one; the last one's ends the story. */
  press: () => void;
  reopen: () => void;
  turned: boolean;
};

/** The story of a goal's plan, kept in this tab, so leaving the wait and coming back finds its place. */
export function useStory({ goalId, kind }: Pick<GoalView, "kind"> & { goalId: string }): Story {
  const words = useBeatWords();
  const [place, setPlace] = useState(START);
  const keys = BEATS[kind];
  const index = Math.min(place.beat, keys.length - 1);
  const key = keys[index] ?? keys[0];
  const isLast = index === keys.length - 1;
  const storageKey = `zoonk:how-it-works:${goalId}`;

  useLayoutEffect(() => {
    const kept = placeSchema.safeParse(tabStorage.getJson(storageKey));

    if (kept.success) {
      setPlace(kept.data);
    }
  }, [storageKey]);

  const keep = (next: Place) => {
    setPlace(next);
    tabStorage.set(storageKey, JSON.stringify(next));
  };

  const leave = () => keep({ ...place, left: true });

  return {
    beat: { ...words[key], key },
    count: keys.length,
    index,
    isLast,
    leave,
    left: place.left,
    press: () => {
      if (!place.turned) {
        keep({ ...place, turned: true });
      } else if (isLast) {
        leave();
      } else {
        keep({ beat: index + 1, left: false, turned: false });
      }
    },
    reopen: () => keep(START),
    turned: place.turned,
  };
}
