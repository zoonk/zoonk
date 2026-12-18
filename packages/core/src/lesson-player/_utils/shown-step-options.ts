import { withLearnerVisual } from "../../library/quality/learner-visual";
import { isCaseContent } from "../../library/steps/contract/simulation-content";
import { hideMatchPairs } from "../../player/contracts/match-order";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { hideAnswerOrder } from "../../player/contracts/word-bank-order";
import { showChoices } from "../../sessions/_utils/choice-order";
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
            options: showChoices({ items: content.options, language, seed: `${seed}:options` }),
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

function showActivity({
  language,
  seed,
  step,
}: {
  seed: string;
  language: string;
  step: PlayableActivityStep;
}): PlayableActivityStep {
  const { check } = step.content;

  const content =
    check.kind === "choice"
      ? {
          ...step.content,
          check: {
            ...check,
            options: showChoices({ items: check.options, language, seed: `${seed}:check` }),
          },
        }
      : step.content;

  if (content.template !== "dialogueSimulator") {
    return { ...step, content };
  }

  const replies = showInOrder({ items: content.fields.replies, seed: `${seed}:replies` });
  return { ...step, content: { ...content, fields: { ...content.fields, replies } } };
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

  if (step.kind === "simulation" && isCaseContent(step.content)) {
    const beats = step.content.case.beats.map((beat) => ({
      ...withLearnerVisual(beat),
      moves: showChoices({
        items: beat.moves.map((move, index) => ({ index, text: move.label })),
        language,
        seed: `${seed}:${beat.id}`,
      }).flatMap(({ index }) => beat.moves[index] ?? []),
    }));

    return { ...step, content: { ...step.content, case: { ...step.content.case, beats } } };
  }

  if (step.kind === "spokenAnswer" && step.listening) {
    return {
      ...step,
      listening: showExercise({ exercise: step.listening, lesson, seed: `${seed}:listening` }),
    };
  }

  function showOptions<T extends { text: string }>(items: readonly T[]) {
    return showChoices({ items, language, seed: opener ? undefined : seed });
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
  const seed = `lesson:${userId}:${lesson.id}:${finishedAt?.getTime() ?? "first"}`;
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
