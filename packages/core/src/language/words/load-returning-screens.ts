import "server-only";
import { findPlayableStepRows } from "../../lesson-player/_utils/lesson-rows";
import { showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { toBuildingStep } from "../../lesson-player/grade-step-answer";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type MistakeLessonReplay, loadLessonReplays } from "../../mistakes/mistake-replay";
import { type ReturningLine } from "./pick-returning-lines";

function askForLine(step: PlayableLibraryStep, form: ReturningLine["form"]) {
  if (step.kind !== "spokenAnswer") {
    return step;
  }

  const { fromMemory, listening } = step;

  if (!fromMemory || form === "say") {
    return fromMemory ? step : null;
  }

  return listening && toBuildingStep({ listening, step, tiles: fromMemory.tiles });
}

/**
 * The picked lines as their lessons' own screens, in order, laid out for this learner. One whose
 * content can't be shown any more is left out.
 */
export async function loadReturningScreens({
  lines,
  seed,
  userId,
}: {
  lines: readonly ReturningLine[];
  seed: string;
  userId: string;
}): Promise<(MistakeLessonReplay & { shown: PlayableLibraryStep })[]> {
  const rows = await findPlayableStepRows({ stepIds: lines.map((line) => line.stepId), userId });
  const replays = await loadLessonReplays(rows, undefined, { metBefore: true });

  return lines.flatMap(({ form, stepId }) => {
    const replay = replays.get(stepId)?.[0];
    const step = replay && askForLine(replay.step, form);

    return step
      ? [{ ...replay, shown: showStepOptions({ lesson: replay, seed, step }), step }]
      : [];
  });
}
