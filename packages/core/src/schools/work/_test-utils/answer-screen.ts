import { type LessonStepAnswer } from "../../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../../lesson-player/playable-lesson";
import {
  type ActivityAnswer,
  activityAnswerSchema,
} from "../../../library/activities/activity-answer-schema";
import { getActivityExpected } from "../../../library/activities/activity-expected";

/** Null where a shape has no such answer worth making up. */
export type AnswerPair = { right: LessonStepAnswer | null; wrong: LessonStepAnswer | null };

const NOTHING: AnswerPair = { right: null, wrong: null };

function shiftValues(pairs: Record<string, string>) {
  const values = Object.values(pairs);

  return Object.fromEntries(
    Object.keys(pairs).map((key, index) => [key, values[(index + 1) % values.length] ?? ""]),
  );
}

function spoil(answer: ActivityAnswer): ActivityAnswer | null {
  if (answer.kind === "assignment") {
    return { ...answer, pairs: shiftValues(answer.pairs) };
  }

  if (answer.kind === "numeric") {
    return { ...answer, value: answer.value + 1000 };
  }

  if (answer.kind === "order" || answer.kind === "selection") {
    return { ...answer, ids: answer.ids.toReversed() };
  }

  return answer.kind === "output" ? { ...answer, output: `${answer.output}?` } : null;
}

function toPair(answer: ActivityAnswer | undefined): AnswerPair {
  const wrong = answer && spoil(answer);

  return {
    right: answer ? { answer, kind: "activity" } : null,
    wrong: wrong ? { answer: wrong, kind: "activity" } : null,
  };
}

const STROKE = [
  { x: 0.1, y: 0.1 },
  { x: 0.9, y: 0.9 },
];

function answerActivity({
  content,
}: Extract<PlayableLibraryStep, { kind: "activity" }>): AnswerPair {
  if (content.template === "shortWriting") {
    const pairs: Record<string, string> = Object.fromEntries(
      content.fields.parts.map((part) => [part.id, `I would say it kindly, ${part.id}`]),
    );

    return toPair({ kind: "assignment", pairs });
  }

  if (content.template === "sketch") {
    return toPair({ kind: "sketch", strokes: [STROKE] });
  }

  const expected = getActivityExpected(content);

  if (expected?.kind === "numeric") {
    return toPair({ kind: "numeric", value: expected.value });
  }

  if (expected?.kind === "interaction") {
    return toPair(activityAnswerSchema.safeParse(expected.answer).data);
  }

  return content.check.kind === "choice"
    ? pickOption(content.check.options, (optionId) => ({
        answer: { kind: "choice", optionId },
        kind: "activity",
      }))
    : NOTHING;
}

function pickOption(
  options: readonly { id: string; isCorrect: boolean }[],
  toAnswer: (optionId: string) => LessonStepAnswer,
): AnswerPair {
  const [right, wrong] = [true, false].map((isCorrect) =>
    options.find((option) => option.isCorrect === isCorrect),
  );

  return { right: right ? toAnswer(right.id) : null, wrong: wrong ? toAnswer(wrong.id) : null };
}

function arrange(kind: "listening" | "reading", text = ""): AnswerPair {
  const arrangedWords = text.split(" ");

  return {
    right: { arrangedWords, kind },
    wrong: { arrangedWords: arrangedWords.toReversed(), kind },
  };
}

function answerExercise(step: Extract<PlayableLibraryStep, { exercise: object }>): AnswerPair {
  const { content, sentence, translationOptions, word } = step.exercise;

  if (step.kind === "multipleChoice" && "options" in content) {
    return pickOption(content.options, (selectedOptionId) => ({
      kind: "multipleChoice",
      selectedOptionId,
    }));
  }

  if (step.kind === "fillBlank" && "answers" in content && "distractors" in content) {
    return {
      right: { kind: "fillBlank", userAnswers: content.answers },
      wrong: { kind: "fillBlank", userAnswers: content.distractors.slice(0, 1) },
    };
  }

  if (step.kind === "translation") {
    const options = translationOptions.map(({ id }) => ({ id, isCorrect: id === word?.id }));
    return pickOption(options, (selectedOptionId) => ({ kind: "translation", selectedOptionId }));
  }

  if (step.kind === "listening") {
    return arrange(step.kind, sentence?.translation);
  }

  return step.kind === "reading" ? arrange(step.kind, sentence?.sentence) : NOTHING;
}

/** A right and a wrong answer to a screen, for every kind that has one. */
export function answerScreen(step: PlayableLibraryStep): AnswerPair {
  if ("exercise" in step) {
    return answerExercise(step);
  }

  if (step.kind === "activity") {
    return answerActivity(step);
  }

  if (step.kind === "check") {
    return pickOption(step.content.options, (optionId) => ({ kind: "check", optionId }));
  }

  if (step.kind === "spokenAnswer") {
    return {
      right: { kind: "spokenAnswer", text: step.content.targetText },
      wrong: { kind: "spokenAnswer", text: "Something else" },
    };
  }

  const accepted = step.kind === "typedAnswer" ? step.content.acceptedAnswers?.[0] : null;
  return accepted ? { right: { kind: "typedAnswer", text: accepted }, wrong: null } : NOTHING;
}
