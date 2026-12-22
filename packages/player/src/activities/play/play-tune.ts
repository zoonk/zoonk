import { exerciseDraft } from "../../lesson/_utils/lesson-place";
import { type LessonScreen } from "../../lesson/lesson-player-screen";
import { type LessonPlayerState } from "../../lesson/lesson-player-state";
import { getPlayStep, readPlayWork } from "./play-progress";

/** The tune being played, which names the screen in place of the lesson. */
export function getTuneTitle({
  screen,
  state,
}: {
  screen: LessonScreen;
  state: LessonPlayerState;
}): string | undefined {
  const step = getPlayStep(screen);

  if (!step || screen.practice?.view !== "exercise") {
    return undefined;
  }

  const part = readPlayWork(exerciseDraft(state, step.stepId)?.work)?.part ?? 0;
  return step.score.parts[part]?.title;
}
