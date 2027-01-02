import { type AnswerVerdict } from "@zoonk/db/enums";
import { type GivenQuestion } from "../work/assignment-content";
import { TRUE_FALSE } from "../work/question-choices";
import { type TestRules, picksItself } from "./test-rules";

/** One answer as its student gave it, in the saved question's own places. */
export type TalliedAnswer = {
  enrollmentId: string;
  /** Null for a blank, for two marks on paper, for words, and for a question that isn't about choices. */
  picked: number | null;
  points: number | null;
  questionId: string;
  verdict: AnswerVerdict;
};

/** Fewer than this many answers says nothing about a class. */
const FEWEST_ANSWERS = 3;

function isRight(question: GivenQuestion, place: number): boolean {
  if (question.format === "trueFalse") {
    return TRUE_FALSE[place] === question.content.isTrue;
  }

  return (
    question.format === "multipleChoice" && Boolean(question.content.options[place]?.isCorrect)
  );
}

export type QuestionTally = {
  /** Who left it with no answer. */
  blanks: number;
  /** What each choice got, in the question's own order. Empty for one with no choices. */
  choices: { count: number; isRight: boolean; text: string | null }[];
  of: number;
  questionId: string;
  right: number;
};

export function tallyQuestion(
  question: GivenQuestion,
  answers: readonly TalliedAnswer[],
): QuestionTally {
  const own = answers.filter(
    ({ questionId, verdict }) => questionId === question.id && verdict !== "waiting",
  );

  const texts = {
    multipleChoice:
      question.format === "multipleChoice" ? question.content.options.map(({ text }) => text) : [],
    trueFalse: [null, null],
  };

  const shown =
    question.format === "multipleChoice" || question.format === "trueFalse"
      ? texts[question.format]
      : [];

  return {
    blanks: own.filter(({ verdict }) => verdict === "notAnAnswer").length,
    choices: shown.map((text, place) => ({
      count: own.filter(({ picked }) => picked === place).length,
      isRight: isRight(question, place),
      text,
    })),
    of: own.length,
    questionId: question.id,
    right: own.filter(({ verdict }) => verdict === "right").length,
  };
}

/** The question most of the class missed, when somebody did. A key that was wrong says nothing of the class. */
export function findMostMissed({
  questions,
  tallies,
}: {
  questions: readonly GivenQuestion[];
  tallies: readonly QuestionTally[];
}): QuestionTally | null {
  const fair = new Set(questions.flatMap((one) => (one.everyoneGetsPoints ? [] : [one.id])));

  const missed = tallies.filter(
    ({ of, questionId, right }) => fair.has(questionId) && of >= FEWEST_ANSWERS && right < of,
  );

  return missed.toSorted((a, b) => a.right / a.of - b.right / b.of || b.of - a.of)[0] ?? null;
}

/** By skill, in the order the test asks them. The part of the answers that were right. */
export function tallySkills({
  questions,
  tallies,
}: {
  questions: readonly GivenQuestion[];
  tallies: readonly QuestionTally[];
}): { of: number; right: number; skillId: string }[] {
  const skills = Map.groupBy(
    questions.filter(({ everyoneGetsPoints, skillId }) => skillId && !everyoneGetsPoints),
    ({ skillId }) => skillId ?? "",
  );

  return [...skills].map(([skillId, own]) => {
    const ids = new Set(own.map(({ id }) => id));
    const counted = tallies.filter(({ questionId }) => ids.has(questionId));

    return {
      of: counted.reduce((sum, { of }) => sum + of, 0),
      right: counted.reduce((sum, { right }) => sum + right, 0),
      skillId,
    };
  });
}

/** What a student was asked: all of their version, or what they answered where each question follows from the last. */
export function listAsked<Asked extends { questionId: string }>({
  answers,
  rules,
  version,
}: {
  /** Their own. */
  answers: readonly Pick<TalliedAnswer, "questionId">[];
  rules: Pick<TestRules, "isFirst" | "way">;
  version: readonly Asked[];
}): readonly Asked[] {
  const said = new Set(answers.map(({ questionId }) => questionId));
  return picksItself(rules) ? version.filter(({ questionId }) => said.has(questionId)) : version;
}

/**
 * A student's points, of what their own version could give. A question with no answer gives nothing, and one
 * still waiting for the teacher isn't counted on either side.
 */
export function scoreStudent({
  answers,
  asked,
  questions,
}: {
  answers: readonly Pick<TalliedAnswer, "points" | "questionId" | "verdict">[];
  /** The questions their version asks. */
  asked: readonly { questionId: string }[];
  questions: readonly GivenQuestion[];
}): { got: number; of: number; waiting: number } {
  const own = questions.filter(({ id }) => asked.some(({ questionId }) => questionId === id));
  const waiting = answers.filter(({ verdict }) => verdict === "waiting");
  const notYet = new Set(waiting.map(({ questionId }) => questionId));
  const said = new Set(answers.map(({ questionId }) => questionId));

  // Nobody marked it on their sheet, and everyone gets the points all the same.
  const given = own.filter(({ everyoneGetsPoints, id }) => everyoneGetsPoints && !said.has(id));

  return {
    got: [...answers, ...given].reduce((sum, { points }) => sum + (points ?? 0), 0),
    of: own.filter(({ id }) => !notYet.has(id)).reduce((sum, { points }) => sum + points, 0),
    waiting: waiting.length,
  };
}

/** What one student brings of a skill, from the few questions the year's first test asks on it. */
export function weighFirst(
  answers: readonly Pick<TalliedAnswer, "verdict">[],
): "empty" | "full" | "half" {
  const right = answers.filter(({ verdict }) => verdict === "right").length;

  if (right === 0) {
    return "empty";
  }

  return right === answers.length ? "full" : "half";
}
