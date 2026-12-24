import { endsInGoal } from "@zoonk/core/library/activities/guide/turn-progress";
import { useState } from "react";
import { exerciseDraft } from "../lesson/_utils/lesson-place";
import { type LessonPlayerRuntime } from "../lesson/lesson-player-context";
import { getGuidedStep, hasGuide } from "./guide-work";

/**
 * A practice reached through its story ends on its tool's own screen, which is the lesson's: from
 * there, Previous goes back to the story before it leaves the practice.
 */
export function useStoryAgain(runtime: LessonPlayerRuntime): LessonPlayerRuntime {
  const { actions, screen, state } = runtime;
  const { step } = screen;
  const [reread, setReread] = useState<number | null>(null);

  const isOnTool =
    hasGuide(step) &&
    endsInGoal(step.guide) &&
    (state.phase === "playing" || state.phase === "feedback") &&
    !getGuidedStep(step, {
      answer: state.answers[step.id],
      draft: exerciseDraft(state, step.id)?.work,
    });

  if (reread !== null && (!isOnTool || reread !== state.position)) {
    setReread(null);
  }

  if (!isOnTool) {
    return runtime;
  }

  return reread === state.position
    ? { ...runtime, screen: { ...screen, leaveStory: () => setReread(null) } }
    : {
        ...runtime,
        actions: { ...actions, goBack: () => setReread(state.position) },
        screen: { ...screen, canGoBack: true },
      };
}
