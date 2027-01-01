"use client";

import { type GoalView } from "@zoonk/core/goals/goal-contract";
import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { parseJsonOrNull } from "@zoonk/utils/json";
import { useState } from "react";
import { z } from "zod";
import { tabStorage } from "../_utils/device-storage";
import { useLearnAnalytics } from "../learn-context";
import { BEATS, type Beat, useBeatWords } from "./beats";

const placeSchema = z.object({
  beat: z.int().nonnegative(),
  /** `new` until the learner presses something in it, `told` once they reach its end. */
  state: z.enum(["new", "open", "skipped", "told"]),
  turned: z.boolean(),
});

type Place = z.infer<typeof placeSchema>;

const START: Place = { beat: 0, state: "new", turned: false };

function readPlace(kept: string | null): Place {
  return placeSchema.safeParse(kept && parseJsonOrNull(kept)).data ?? START;
}

export type Story = Pick<Place, "state" | "turned"> & {
  beat: Beat;
  count: number;
  index: number;
  /** Read to its end: nothing of it is left to show. */
  isOver: boolean;
  /** From its first beat, for a learner who asks how it works. */
  open: () => void;
  /** Turns the beat, then opens the next one; the last one's ends the story. */
  press: () => void;
  skip: () => void;
};

/** The story of a goal's plan, kept in this tab, so leaving the screen and coming back finds its place. */
export function useStory({ goalId, kind }: Pick<GoalView, "kind"> & { goalId: string }): Story {
  const words = useBeatWords();
  const { track } = useLearnAnalytics();
  const storageKey = `zoonk:how-it-works:${goalId}`;

  const kept = useBrowserValue(
    () => tabStorage.get(storageKey),
    () => null,
  );

  const [moved, setMoved] = useState<Place | null>(null);
  const place = moved ?? readPlace(kept);
  const keys = BEATS[kind];
  const index = Math.min(place.beat, keys.length - 1);
  const key = keys[index] ?? keys[0];
  const isLast = index === keys.length - 1;

  const keep = (next: Place) => {
    setMoved(next);
    tabStorage.set(storageKey, JSON.stringify(next));
  };

  const close = (state: "skipped" | "told") => {
    keep({ ...place, state });

    track({
      name: "Onboarding Progressed",
      properties: {
        at: Date.now(),
        goal_id: goalId,
        stage: "how_it_works_closed",
        status: state,
        step: key,
      },
    });
  };

  return {
    beat: { ...words[key], key },
    count: keys.length,
    index,
    isOver: isLast && place.turned,
    open: () => keep({ ...START, state: "open" }),
    press: () => {
      if (!place.turned) {
        keep({ ...place, state: "open", turned: true });
      } else if (isLast) {
        close("told");
      } else {
        keep({ beat: index + 1, state: "open", turned: false });
      }
    },
    skip: () => close("skipped"),
    state: place.state,
    turned: place.turned,
  };
}
