import "server-only";
import { showStepOptions } from "../../lesson-player/_utils/shown-step-options";
import { toBuildingStep, toPlainPrompt } from "../../lesson-player/grade-step-answer";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { type LessonScreen, loadLessonScreens } from "../../mistakes/load-lesson-screens";
import { type ReturningLine, pickReturningLines } from "./pick-returning-lines";

type ReturningScreen = LessonScreen & {
  /** Its line is one to say, built from tiles this time. */
  builds: true | undefined;
  shown: PlayableLibraryStep;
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

/** Each line's own lesson screen, or null when its content can't be shown any more. */
async function loadScreens({
  lines,
  seed,
  userId,
}: {
  lines: readonly ReturningLine[];
  seed: string;
  userId: string;
}): Promise<(readonly [ReturningLine, ReturningScreen | null])[]> {
  const screens = await loadLessonScreens({
    metBefore: true,
    stepIds: lines.map((line) => line.stepId),
    userId,
  });

  return lines.map((line) => {
    const screen = screens.get(line.stepId);

    if (!screen || (screen.lesson.step.kind === "spokenAnswer" && !screen.lesson.step.fromMemory)) {
      return [line, null];
    }

    const { lesson } = screen;
    const builds = line.form === "build" && lesson.step.kind === "spokenAnswer" ? true : undefined;
    const step = toReturningStep({ builds, step: lesson.step });

    return [line, { ...screen, builds, shown: showStepOptions({ lesson, seed, step }) }];
  });
}

/**
 * The screens that bring words back, laid out for this learner. A line whose stored screen can't be
 * shown any more is passed over and the rest picked again, so a full set is one that can be played.
 */
export async function loadReturningScreens({
  loaded = new Map(),
  userId,
  ...picking
}: Parameters<typeof pickReturningLines>[0] & {
  /** What earlier picks loaded: null for a line that can't be shown. */
  loaded?: ReadonlyMap<ReturningLine, ReturningScreen | null>;
  userId: string;
}): Promise<ReturningScreen[]> {
  const picked = pickReturningLines({
    ...picking,
    lines: picking.lines.filter((line) => loaded.get(line) !== null),
  });

  const missing = picked.filter((line) => !loaded.has(line));

  if (missing.length === 0) {
    return picked.flatMap((line) => loaded.get(line) ?? []);
  }

  const screens = await loadScreens({ lines: missing, seed: picking.seed, userId });
  return loadReturningScreens({ ...picking, loaded: new Map([...loaded, ...screens]), userId });
}
