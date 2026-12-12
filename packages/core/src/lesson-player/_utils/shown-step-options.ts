import { withLearnerVisual } from "../../library/quality/learner-visual";
import { hideMatchPairs } from "../../player/contracts/match-order";
import { withTileWords } from "../../player/contracts/prepare-lesson-data";
import { hideAnswerOrder } from "../../player/contracts/word-bank-order";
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
  const shown = withTileWords({ exercise, lesson });

  const right = showInOrder({
    items: exercise.matchColumnsRightItems,
    seed: `${seed}:matchColumns`,
  });

  return {
    ...exercise,
    content:
      "options" in content
        ? { ...content, options: showInOrder({ items: content.options, seed: `${seed}:options` }) }
        : content,
    fillBlankOptions: showInOrder({ items: exercise.fillBlankOptions, seed: `${seed}:fillBlank` }),
    matchColumnsRightItems:
      "pairs" in content ? hideMatchPairs({ pairs: content.pairs, right }) : right,
    translationOptions: showInOrder({
      items: exercise.translationOptions,
      seed: `${seed}:translation`,
    }),
    wordBankOptions: hideAnswerOrder({
      bank: showInOrder({ items: shown.wordBankOptions, seed: `${seed}:wordBank` }),
      screen: exercise,
    }),
  };
}

function showActivity({
  seed,
  step,
}: {
  seed: string;
  step: PlayableActivityStep;
}): PlayableActivityStep {
  const { check } = step.content;

  const content =
    check.kind === "choice"
      ? {
          ...step.content,
          check: {
            ...check,
            options: showInOrder({ items: check.options, seed: `${seed}:check` }),
          },
        }
      : step.content;

  if (content.template !== "dialogueSimulator") {
    return { ...step, content };
  }

  const replies = showInOrder({ items: content.fields.replies, seed: `${seed}:replies` });
  return { ...step, content: { ...content, fields: { ...content.fields, replies } } };
}

type Showing = { lesson: Lesson; seed: string; step: PlayableLibraryStep };

function showScreen({ lesson, seed, step }: Showing) {
  if ("exercise" in step) {
    return { ...step, exercise: showExercise({ exercise: step.exercise, lesson, seed }) };
  }

  if (step.kind === "activity") {
    return showActivity({ seed, step });
  }

  if (step.kind === "challenge") {
    const nodes = step.content.nodes.map((node) => ({
      ...withLearnerVisual(node),
      choices: showInOrder({ items: node.choices, seed: `${seed}:${node.id}` }),
    }));

    return { ...step, content: { ...step.content, nodes } };
  }

  if (step.kind === "spokenAnswer" && step.listening) {
    return {
      ...step,
      listening: showExercise({ exercise: step.listening, lesson, seed: `${seed}:listening` }),
    };
  }

  if (step.kind === "check") {
    const options = showInOrder({ items: step.content.options, seed });
    return { ...step, content: { ...step.content, options } };
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const options = showInOrder({ items: step.content.options, seed });
    return { ...step, content: { ...step.content, options } };
  }

  return step;
}

function showScreenVisual<T extends PlayableLibraryStep>(step: T): T {
  return "content" in step && "visual" in step.content
    ? { ...step, content: withLearnerVisual(step.content) }
    : step;
}

/** One sitting of a lesson runs until the learner's next finish, so a replay after finishing gets new orders. */
export function getLessonSitting({
  finishedAt,
  lessonId,
  userId,
}: {
  finishedAt: Date | null;
  lessonId: string;
  userId: string;
}): string {
  return `lesson:${userId}:${lessonId}:${finishedAt?.getTime() ?? "first"}`;
}

/**
 * Lays out what a screen offers to pick from in the order one sitting shows it. Answers name an
 * option or a word, never a place, so a sitting can move them and a replay tests what they say.
 */
export function showStepOptions({ lesson, seed, step }: Showing): PlayableLibraryStep {
  return showScreen({ lesson, seed: `${seed}:${step.id}`, step: showScreenVisual(step) });
}
