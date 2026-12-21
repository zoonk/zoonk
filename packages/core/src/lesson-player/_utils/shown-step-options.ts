import { showAssignment } from "../../library/activities/activity-templates";
import { sceneView } from "../../library/activities/templates/scene";
import { sceneLabels } from "../../library/activities/templates/scene-kit";
import { withLearnerVisual } from "../../library/quality/learner-visual";
import { hideMatchPairs } from "../../player/contracts/match-order";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { hideAnswerOrder } from "../../player/contracts/word-bank-order";
import { showChoices, showLessonChoices } from "../../sessions/_utils/choice-order";
import { showInOrder } from "../../sessions/_utils/shown-order";
import {
  type PlayableActivityStep,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
} from "../playable-lesson";

type Exercise = PlayableLanguageStep["exercise"];

type Lesson = { language: string; targetLanguage: string | null };

function showExercise({
  exercise,
  lesson,
  seed,
}: {
  exercise: Exercise;
  lesson: Lesson;
  seed: string;
}): Exercise {
  const { content } = exercise;
  const { language } = lesson;
  const shown = withTileWords({ exercise, lesson });

  const right = showInOrder({
    items: exercise.matchColumnsRightItems,
    seed: `${seed}:matchColumns`,
  });

  return {
    ...exercise,
    content:
      "options" in content
        ? {
            ...content,
            options: showLessonChoices({
              items: content.options,
              language,
              seed: `${seed}:options`,
            }),
          }
        : content,
    fillBlankOptions: showChoices({
      items: exercise.fillBlankOptions,
      language,
      seed: `${seed}:fillBlank`,
    }),
    matchColumnsRightItems:
      "pairs" in content ? hideMatchPairs({ pairs: content.pairs, right }) : right,
    translationOptions: showChoices({
      items: exercise.translationOptions,
      language,
      seed: `${seed}:translation`,
    }),
    wordBankOptions: hideAnswerOrder({
      bank: showInOrder({ items: shown.wordBankOptions, seed: `${seed}:wordBank` }),
      screen: exercise,
    }),
  };
}

export function assignScene({
  step,
  seed,
  language,
}: {
  step: PlayableLibraryStep;
  seed: string;
  language: string;
}): PlayableLibraryStep {
  if (step.kind !== "activity" || step.content.template !== "scene") {
    return step;
  }

  const { fields } = step.content;

  const rounds = fields.rounds.map(({ variants, start }, index) => ({
    start,
    variants: showInOrder({ items: variants, seed: `${seed}:scene:${index}` }).slice(0, 1),
  }));

  return {
    ...step,
    content: { ...step.content, fields: { ...fields, labels: sceneLabels(language), rounds } },
  };
}

export function lessonSeed(userId: string, lessonId: string, finishedAt: Date | null) {
  return `lesson:${userId}:${lessonId}:${finishedAt?.getTime() ?? "first"}`;
}

function showActivity({
  language,
  seed,
  step,
}: {
  seed: string;
  language: string;
  step: PlayableActivityStep;
}): PlayableActivityStep {
  if (step.content.template === "fillTable" || step.content.template === "categorize") {
    return { ...step, content: showAssignment(step.content, language) };
  }

  if (step.content.template === "scene") {
    const assigned = assignScene({ language, seed, step });

    if (assigned.kind === "activity" && assigned.content.template === "scene") {
      return {
        ...assigned,
        content: {
          ...assigned.content,
          check: { explanation: " ", kind: "interaction" },
          fields: sceneView(assigned.content.fields, sceneLabels(language)),
        },
      };
    }
  }

  const { check } = step.content;

  if (
    step.content.template === "formulaModel" &&
    step.content.fields.setup &&
    check.kind === "numeric"
  ) {
    return {
      ...step,
      content: {
        ...step.content,
        check: {
          answer: 0,
          explanation: " ",
          kind: "numeric",
          question: check.question,
          tolerance: { kind: "absolute", value: 0 },
        },
        fields: { ...step.content.fields, outputs: [{ formula: "0", id: "position", label: " " }] },
      },
      roundedAnswer: null,
    };
  }

  const content =
    check.kind === "choice"
      ? {
          ...step.content,
          check: {
            ...check,
            options: showLessonChoices({ items: check.options, language, seed: `${seed}:check` }),
          },
        }
      : step.content;

  return { ...step, content };
}

type Showing = { lesson: Lesson; opener?: boolean; seed: string; step: PlayableLibraryStep };

function showScreen({ lesson, opener = false, seed, step }: Showing) {
  const { language } = lesson;

  if ("exercise" in step) {
    return { ...step, exercise: showExercise({ exercise: step.exercise, lesson, seed }) };
  }

  if (step.kind === "activity") {
    return showActivity({ language, seed, step });
  }

  if (step.kind === "spokenAnswer" && step.listening) {
    return {
      ...step,
      listening: showExercise({ exercise: step.listening, lesson, seed: `${seed}:listening` }),
    };
  }

  function showOptions<T extends { id: string; text: string }>(items: readonly T[]) {
    return showLessonChoices({ items, language, seed: opener ? undefined : seed });
  }

  if (step.kind === "check") {
    return { ...step, content: { ...step.content, options: showOptions(step.content.options) } };
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    return { ...step, content: { ...step.content, options: showOptions(step.content.options) } };
  }

  return step;
}

function showScreenVisual<T extends PlayableLibraryStep>(step: T): T {
  return "content" in step && "visual" in step.content
    ? { ...step, content: withLearnerVisual(step.content) }
    : step;
}

/** One sitting of a lesson runs until the learner's next finish, so a replay after finishing gets new orders. */
export function showLessonSteps({
  finishedAt,
  lesson,
  steps,
  userId,
}: {
  finishedAt: Date | null;
  lesson: Lesson & { id: string; steps: readonly { id: string }[]; visibility: string };
  steps: readonly PlayableLibraryStep[];
  userId: string;
}) {
  const seed = lessonSeed(userId, lesson.id, finishedAt);
  const opener = lesson.visibility === "public" ? lesson.steps[0]?.id : undefined;

  return steps.map((step) => showStepOptions({ lesson, opener: step.id === opener, seed, step }));
}

/**
 * Lays out what a screen offers to pick from in the order one sitting shows it. Answers name an
 * option or a word, never a place, so a sitting can move them and a replay tests what they say.
 */
export function showStepOptions({ lesson, opener, seed, step }: Showing): PlayableLibraryStep {
  return showScreen({ lesson, opener, seed: `${seed}:${step.id}`, step: showScreenVisual(step) });
}
