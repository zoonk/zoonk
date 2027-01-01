import { type WorkAnswer } from "@zoonk/db";
import { z } from "zod";
import { FIRST_VERSION } from "../work/assignment-content";
import { openWords } from "../work/own-words";
import { TRUE_FALSE } from "../work/question-choices";
import { readSavedAnswer } from "../work/saved-answer";
import { showQuestion } from "../work/show-question";
import { type ReadTest } from "./hold-test";
import { countFirst, pickNextFirst } from "./pick-test";
import { type TestRules, picksItself } from "./test-rules";

const MAX_TEXT = 20_000;

export const testAnswerSchema = z.union([
  z.strictObject({ selectedIndex: z.int().min(0) }),
  z.strictObject({ number: z.number() }),
  z.strictObject({ text: z.string().max(MAX_TEXT) }),
]);

export type TestAnswer = z.infer<typeof testAnswerSchema>;

export type ShownTestQuestion = ReturnType<typeof showQuestion> & {
  /** What they said so far, in their own version's places. Never whether it was right. */
  own: TestAnswer | null;
  /** When they said it, by the server's clock. */
  saidAt: string | null;
};

/** A saved answer back in the places its student's version shows. */
function toOwnAnswer({
  answer: { answer, words },
  choices,
}: {
  answer: Pick<WorkAnswer, "answer" | "words">;
  choices: readonly number[];
}): TestAnswer | null {
  if (words !== null) {
    return { text: openWords(words).join("\n") };
  }

  const { given } = readSavedAnswer(answer);

  const saved = z
    .union([
      z.object({ isTrue: z.boolean() }),
      z.object({ selectedIndex: z.int() }),
      z.object({ number: z.number() }),
    ])
    .safeParse(given).data;

  if (!saved || "number" in saved) {
    return saved ?? null;
  }

  const place = "isTrue" in saved ? TRUE_FALSE.indexOf(saved.isTrue) : saved.selectedIndex;
  const selectedIndex = choices.indexOf(place);
  return selectedIndex === -1 ? null : { selectedIndex };
}

function showOwnQuestions({
  answers,
  test: { content },
  variant,
}: {
  answers: readonly WorkAnswer[];
  test: ReadTest;
  variant: string;
}): ShownTestQuestion[] {
  return (content.versions[variant] ?? []).flatMap(({ choices, questionId }) => {
    const question = content.questions.find(({ id }) => id === questionId);

    const answer = answers.find(({ questionKey }) => questionKey === questionId);

    return question
      ? [
          {
            ...showQuestion({ choices, question }),
            own: answer ? toOwnAnswer({ answer, choices }) : null,
            saidAt: answer?.answeredAt.toISOString() ?? null,
          },
        ]
      : [];
  });
}

/** How many questions a test asks a student: their own version's, or fewer where a screen picks them as it goes. */
export function countAsked({
  content: { questions, versions },
  rules,
  variant,
}: {
  content: {
    questions: readonly { id: string; skillId: string | null }[];
    versions: Readonly<Record<string, readonly unknown[]>>;
  };
  rules: Pick<TestRules, "isFirst" | "way">;
  variant: string | null;
}): number {
  return picksItself(rules)
    ? countFirst(questions)
    : (versions[variant ?? FIRST_VERSION]?.length ?? 0);
}

function listLevels({ content, rules }: ReadTest) {
  return content.questions.map(({ id, skillId }) => ({
    id,
    level: rules.levels[id] ?? 0,
    skillId,
  }));
}

/** The question the year's first test asks this student now. Null when it has asked them enough. */
export function findNextFirst(answers: readonly WorkAnswer[], test: ReadTest): string | null {
  return pickNextFirst({
    answers: answers
      .toSorted((a, b) => a.answeredAt.getTime() - b.answeredAt.getTime())
      .map(({ questionKey, verdict }) => ({
        isRight: verdict === "right",
        questionId: questionKey,
      })),
    questions: listLevels(test),
  });
}

/** All of a test, or for the year's first only the question that comes now. */
export function showOpen(given: Parameters<typeof showOwnQuestions>[0]): ShownTestQuestion[] {
  const { answers, test } = given;
  const questions = showOwnQuestions(given);

  if (!test.rules.isFirst) {
    return questions;
  }

  const next = findNextFirst(answers, test);
  return questions.filter(({ questionId }) => questionId === next);
}
