import "server-only";
import { findPlayableStepRows, getAnswerSkillId } from "../../lesson-player/_utils/lesson-rows";
import { showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { toBuildingStep, toPlainPrompt } from "../../lesson-player/grade-step-answer";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type MistakeLessonReplay, loadLessonReplays } from "../../mistakes/mistake-replay";
import { type ReturningLine } from "./pick-returning-lines";

type ReturningScreen = {
  /** Its line is one to say, built from tiles this time. */
  builds: true | undefined;
  /** The screen as its lesson stores it. */
  lesson: MistakeLessonReplay;
  shown: PlayableLibraryStep;
  skillId: string | null;
};

/** The screen as it comes back, asked from memory. `builds` has a line to say built from tiles. */
export function toReturningStep({
  builds = false,
  step,
}: {
  builds?: boolean;
  step: PlayableLibraryStep;
}): PlayableLibraryStep {
  if (builds && step.kind === "spokenAnswer" && step.fromMemory && step.listening) {
    return toBuildingStep({ listening: step.listening, step, tiles: step.fromMemory.tiles });
  }

  return step.kind === "reading" && "exercise" in step
    ? { ...step, exercise: { ...step.exercise, readingPromptWords: toPlainPrompt(step.exercise) } }
    : step;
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
  lines: readonly Pick<ReturningLine, "form" | "stepId">[];
  seed: string;
  userId: string;
}): Promise<ReturningScreen[]> {
  const rows = await findPlayableStepRows({ stepIds: lines.map((line) => line.stepId), userId });
  const replays = await loadLessonReplays(rows, undefined, { metBefore: true });

  return lines.flatMap(({ form, stepId }) => {
    const lesson = replays.get(stepId)?.[0];
    const row = rows.find((candidate) => candidate.id === stepId);

    if (!lesson || !row || (lesson.step.kind === "spokenAnswer" && !lesson.step.fromMemory)) {
      return [];
    }

    const builds = form === "build" && lesson.step.kind === "spokenAnswer" ? true : undefined;
    const step = toReturningStep({ builds, step: lesson.step });

    const skillId = getAnswerSkillId({
      lessonSkillIds: row.lesson.skills.map((skill) => skill.skillId),
      stepSkillId: row.skillId,
    });

    return [{ builds, lesson, shown: showStepOptions({ lesson, seed, step }), skillId }];
  });
}
