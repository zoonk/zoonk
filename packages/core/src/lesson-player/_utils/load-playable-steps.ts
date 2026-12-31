import "server-only";
import { type CourseLevel, type TransactionClient, db } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { type ExerciseResources, serializeStep } from "../../player/contracts/prepare-lesson-data";
import { type PlayableLibraryStep } from "../playable-lesson";
import { countAsked } from "./drawn-board";
import {
  type ExerciseLesson,
  NO_RESOURCES,
  loadExerciseResources,
} from "./load-exercise-resources";
import {
  type PlayableStepRow,
  type ScreenRow,
  isExerciseRow,
  isTeachingKind,
  readTeachingScreen,
  toExerciseInput,
  toPlayableSteps,
} from "./playable-step";

function isOwnLanguage(lesson: ExerciseLesson) {
  return lesson.targetLanguage
    ? isSameLanguage({ learnerLanguage: lesson.language, targetLanguage: lesson.targetLanguage })
    : false;
}

export type CompletionStep = Pick<PlayableLibraryStep, "id" | "kind"> & {
  /** How many questions it asks, when that isn't one. */
  asked?: number;
  dictation: boolean;
  isMatch: boolean;
  explore?: boolean;
  skillId?: string | null;
};

function completionStep({
  resources,
  row,
  sameLanguage,
}: {
  resources: ExerciseResources;
  row: ScreenRow;
  sameLanguage: boolean;
}): CompletionStep | null {
  const { id, kind } = row;

  if (isTeachingKind(kind)) {
    const screen = readTeachingScreen(kind, row);

    if (!screen) {
      return null;
    }

    const activity = kind === "activity" && "template" in screen.content ? screen.content : null;

    return {
      ...(activity && { asked: countAsked(activity) }),
      dictation: false,
      explore: activity?.check.kind === "explore",
      id,
      isMatch: activity?.template === "matchPairs",
      kind,
      skillId: row.skillId,
    };
  }

  if (!isExerciseRow(row)) {
    return null;
  }

  const [input] = toExerciseInput({ resources, row, sameLanguage });
  const exercise = input && serializeStep(input);

  return exercise
    ? {
        dictation: kind === "listening" && exercise.sentence?.readsItself === true,
        id,
        isMatch: kind === "matchColumns",
        kind: row.kind,
      }
    : null;
}

export async function loadCompletionScreens(lesson: ExerciseLesson & { steps: ScreenRow[] }) {
  const loaded = await loadExerciseResources({
    forCompletion: true,
    lessons: [{ lesson, rows: lesson.steps }],
    tx: db,
  });

  const resources = loaded.get(lesson.id) ?? NO_RESOURCES;
  const sameLanguage = isOwnLanguage(lesson);

  return lesson.steps.flatMap((row) => completionStep({ resources, row, sameLanguage }) ?? []);
}

type PlayableLesson = { lesson: ExerciseLesson & { level: CourseLevel }; rows: PlayableStepRow[] };

type LoadOptions = {
  /** The screens bring back lines the learner met in a lesson they finished. */
  metBefore?: boolean;
  tx?: TransactionClient;
};

/** Each lesson's screens, in the order of `lessons`. */
export async function loadPlayableLessons({
  lessons,
  metBefore,
  tx = db,
}: LoadOptions & { lessons: readonly PlayableLesson[] }): Promise<PlayableLibraryStep[][]> {
  const resources = await loadExerciseResources({ lessons, tx });

  return lessons.map(({ lesson, rows }) =>
    toPlayableSteps({
      languages: {
        language: lesson.language,
        targetLanguage: lesson.targetLanguage ?? lesson.language,
      },
      level: lesson.level,
      metBefore,
      resources: resources.get(lesson.id) ?? NO_RESOURCES,
      rows,
      sameLanguage: isOwnLanguage(lesson),
    }),
  );
}

export async function loadPlayableSteps({
  lesson,
  rows,
  ...options
}: LoadOptions & PlayableLesson): Promise<PlayableLibraryStep[]> {
  const [steps = []] = await loadPlayableLessons({ ...options, lessons: [{ lesson, rows }] });
  return steps;
}
