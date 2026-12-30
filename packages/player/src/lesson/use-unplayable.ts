"use client";

import { isDictation } from "@zoonk/core/lesson-player/playable-lesson";
import { useEffectEvent, useLayoutEffect } from "react";
import { type PlayableLibraryStep } from "./lesson-player-types";
import { useLessonPrompt } from "./lesson-prompt";

/**
 * Reports a screen the learner can neither say nor hear today, before the browser paints it. A
 * lesson leaves such a screen out itself.
 */
export function useUnplayable({
  answered,
  onUnplayable,
  step,
}: {
  answered: boolean;
  onUnplayable?: () => void;
  step: PlayableLibraryStep;
}) {
  const { hearing, mode } = useLessonPrompt();
  const report = useEffectEvent(() => onUnplayable?.());

  const isUnplayable =
    !answered &&
    ((step.kind === "spokenAnswer" && mode === null) || (!hearing && isDictation(step)));

  useLayoutEffect(() => {
    if (isUnplayable) {
      report();
    }
  }, [isUnplayable]);
}
