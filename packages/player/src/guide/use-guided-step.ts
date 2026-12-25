import { exerciseDraft } from "../lesson/_utils/lesson-place";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { type GuidedStep, getGuidedStep, hasGuide } from "./guide-work";

/** The step in view, while its guide is what plays it. */
export function useGuidedStep(): GuidedStep | null {
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  // Trying a tool again goes straight to it: the story was read.
  if (!step || screen.practicingAgain) {
    return null;
  }

  if (screen.leaveStory && hasGuide(step)) {
    return step;
  }

  return getGuidedStep(step, {
    answer: state.answers[step.id],
    draft: exerciseDraft(state, step.id)?.work,
  });
}
