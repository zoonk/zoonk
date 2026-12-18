import { randomUUID } from "node:crypto";
import { normalizeString, segmentWords } from "@zoonk/utils/string";
import { SHOWN_BLANK } from "../../lesson-player/_utils/step-question";
import { type PlayableLanguageStep } from "../../lesson-player/playable-lesson";
import { parseStepContent } from "../../library/steps/contract/step-contract";
import { type LessonQuestion } from "../../sessions/block-payload";

const WRONG_SENTENCES = 3;
const MIN_WRONG_SENTENCES = 2;

export type TaughtStep = {
  language: string;
  lessonId: string;
  /** The learner's first try at this screen in its lesson was wrong. */
  missed: boolean;
  /** The screen in the script the learner reads. */
  shown: PlayableLanguageStep;
  skillId: string;
  /** The screen as its lesson stores it. */
  step: PlayableLanguageStep;
};

export type LanguageQuestion = {
  kind: "blank" | "letter" | "sentence" | "word";
  lessonId: string;
  missed: boolean;
  question: LessonQuestion;
  wordId: string | null;
};

type Text = { romanization?: string | null; text: string };

/** A reading beside only some options would point at them, so all of them show one or none does. */
function writeOptions(options: readonly (Text & { isCorrect: boolean })[]) {
  const romanized = options.every((option) => option.romanization);

  return options.map(({ isCorrect, romanization, text }) => ({
    isCorrect,
    text: romanized ? `${text} (${romanization})` : text,
  }));
}

function isSame(a: string, b: string): boolean {
  return normalizeString(a) === normalizeString(b);
}

function toQuestion({
  kind,
  options,
  question,
  source,
  taught,
  explanation = null,
}: {
  explanation?: string | null;
  kind: LanguageQuestion["kind"];
  options: readonly (Text & { isCorrect: boolean })[];
  question: string;
  source: LessonQuestion["source"];
  taught: TaughtStep;
}): LanguageQuestion {
  return {
    kind,
    lessonId: taught.lessonId,
    missed: taught.missed,
    question: {
      explanation,
      id: randomUUID(),
      language: taught.language,
      options: writeOptions(options),
      question,
      skillId: taught.skillId,
      source,
      stepId: taught.step.id,
    },
    wordId: kind === "word" ? (taught.step.exercise.word?.id ?? null) : null,
  };
}

function toWordQuestion(taught: TaughtStep): LanguageQuestion[] {
  const { translationOptions, word } = taught.shown.exercise;
  const stored = taught.step.exercise.word;

  if (!word || !stored || translationOptions.length < 2) {
    return [];
  }

  return [
    toQuestion({
      kind: "word",
      options: translationOptions.map((option) => ({
        isCorrect: option.id === word.id,
        romanization: option.romanization,
        text: option.word,
      })),
      question: word.translation,
      source: { correctAnswer: stored.word, format: "translation", question: stored.translation },
      taught,
    }),
  ];
}

function toBlankQuestion(taught: TaughtStep): LanguageQuestion[] {
  const { exercise } = taught.shown;

  const { answers, distractors, feedback, question, template } = parseStepContent(
    "fillBlank",
    exercise.content,
  );

  const [answer] = answers;
  const wrong = distractors.filter((distractor) => distractor !== answer);

  if (!answer || answers.length > 1 || wrong.length === 0) {
    return [];
  }

  const stored = parseStepContent("fillBlank", taught.step.exercise.content);

  const romanizations = new Map(
    exercise.fillBlankOptions.map((option) => [option.word, option.romanization]),
  );

  return [
    toQuestion({
      explanation: feedback,
      kind: "blank",
      options: [answer, ...new Set(wrong)].map((text, index) => ({
        isCorrect: index === 0,
        romanization: romanizations.get(text),
        text,
      })),
      question: [question, template.replaceAll("[BLANK]", SHOWN_BLANK)]
        .filter(Boolean)
        .join("\n\n"),
      source: {
        correctAnswer: stored.answers[0] ?? answer,
        format: "fillBlank",
        question: stored.question ?? stored.template.replaceAll("[BLANK]", SHOWN_BLANK),
      },
      taught,
    }),
  ];
}

type Sentence = NonNullable<PlayableLanguageStep["exercise"]["sentence"]>;

function countSharedWords(a: string, b: string): number {
  const words = new Set(segmentWords(a).map((word) => normalizeString(word)));
  return segmentWords(b).filter((word) => words.has(normalizeString(word))).length;
}

/** The sentences most like the right one, so a name or one known word doesn't give it away. */
function findWrongSentences({ all, right }: { all: readonly Sentence[]; right: Sentence }) {
  return all
    .filter(
      (other, index) =>
        !isSame(other.sentence, right.sentence) &&
        !isSame(other.translation, right.translation) &&
        all.findIndex(
          (earlier) =>
            isSame(earlier.sentence, other.sentence) ||
            isSame(earlier.translation, other.translation),
        ) === index,
    )
    .map((other) => ({ other, shared: countSharedWords(right.sentence, other.sentence) }))
    .toSorted((a, b) => b.shared - a.shared)
    .slice(0, WRONG_SENTENCES)
    .map(({ other }) => other);
}

/** A listening screen asks what its sentence means, and a reading screen which sentence says it. */
function toSentenceQuestion(taught: TaughtStep, all: readonly Sentence[]): LanguageQuestion[] {
  const { sentence } = taught.shown.exercise;
  const stored = taught.step.exercise.sentence;

  if (!sentence || !stored || sentence.readsItself) {
    return [];
  }

  const wrong = findWrongSentences({ all, right: sentence });

  if (wrong.length < MIN_WRONG_SENTENCES) {
    return [];
  }

  const options = [sentence, ...wrong].map((option) => ({
    ...option,
    isCorrect: option === sentence,
  }));

  const shared = { explanation: sentence.explanation, kind: "sentence" as const, taught };

  return taught.step.kind === "listening"
    ? [
        toQuestion({
          ...shared,
          options: options.map(({ isCorrect, translation }) => ({ isCorrect, text: translation })),
          question: [sentence.sentence, sentence.romanization].filter(Boolean).join("\n\n"),
          source: {
            correctAnswer: stored.translation,
            format: "listening",
            question: stored.sentence,
          },
        }),
      ]
    : [
        toQuestion({
          ...shared,
          options: options.map((option) => ({
            isCorrect: option.isCorrect,
            romanization: option.romanization,
            text: option.sentence,
          })),
          question: sentence.translation,
          source: {
            correctAnswer: stored.sentence,
            format: "reading",
            question: stored.translation,
          },
        }),
      ];
}

function toLetterQuestions(taught: TaughtStep): LanguageQuestion[] {
  const { pairs } = parseStepContent("matchColumns", taught.shown.exercise.content);
  const words = taught.shown.exercise.vocabularyOptions;

  if (pairs.every((pair) => words.some((word) => isSame(word.word, pair.left)))) {
    return [];
  }

  return pairs.flatMap((pair, index) => {
    const others = pairs.filter((other) => other.left !== pair.left && other.right !== pair.right);

    return others.length > 0
      ? [
          toQuestion({
            kind: "letter",
            options: [
              { isCorrect: true, text: pair.right },
              ...[...others.slice(index), ...others.slice(0, index)]
                .slice(0, WRONG_SENTENCES)
                .map((other) => ({ isCorrect: false, text: other.right })),
            ],
            question: pair.left,
            source: null,
            taught,
          }),
        ]
      : [];
  });
}

export function writeLanguageQuestions(steps: readonly TaughtStep[]): LanguageQuestion[] {
  const sentences = steps.flatMap(({ shown }) =>
    shown.kind === "reply" ? [] : (shown.exercise.sentence ?? []),
  );

  return steps.flatMap((taught) => {
    switch (taught.step.kind) {
      case "translation":
        return toWordQuestion(taught);
      case "fillBlank":
        return toBlankQuestion(taught);
      case "listening":
      case "reading":
        return toSentenceQuestion(taught, sentences);
      case "matchColumns":
        return toLetterQuestions(taught);
      case "reply":
      case "alphabet":
      case "multipleChoice":
      case "vocabulary":
        return [];
      default:
        return taught.step.kind satisfies never;
    }
  });
}

const KINDS = ["sentence", "blank", "word", "letter"] as const satisfies LanguageQuestion["kind"][];

/**
 * Takes the questions the learner missed in their lessons first, then one from the lesson asked
 * about least, then of the kind asked least, so a short practice touches every lesson and varies.
 */
export function pickLanguageQuestions({
  asked = [],
  count,
  questions,
}: {
  asked?: readonly LanguageQuestion[];
  count: number;
  questions: readonly LanguageQuestion[];
}): LanguageQuestion[] {
  if (asked.length >= count || questions.length === 0) {
    return [...asked];
  }

  const rank = (candidate: LanguageQuestion) => [
    candidate.missed ? 0 : 1,
    asked.filter((other) => other.lessonId === candidate.lessonId).length,
    asked.filter((other) => other.kind === candidate.kind).length,
    KINDS.indexOf(candidate.kind),
  ];

  const [next] = questions
    .map((question) => ({ question, rank: rank(question) }))
    .toSorted(
      (a, b) =>
        a.rank.map((value, index) => value - (b.rank[index] ?? 0)).find((diff) => diff !== 0) ?? 0,
    );

  return next
    ? pickLanguageQuestions({
        asked: [...asked, next.question],
        count,
        questions: questions.filter(
          ({ question }) => question.question !== next.question.question.question,
        ),
      })
    : [...asked];
}
