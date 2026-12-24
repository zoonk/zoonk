import { describe, expect, it } from "vitest";
import {
  type GivenQuestion,
  assignmentContentSchemas,
  readAssignmentContent,
} from "./assignment-content";
import { getQuestionPoints, gradeQuestion } from "./grade-question";
import { makeVersion } from "./make-version";
import { type QuestionAnswer, readShownAnswer } from "./question-answer";
import { showQuestion } from "./show-question";

const assignmentId = "0190f3c4-0000-7000-8000-000000000001";

const base = {
  citation: null,
  itemId: null,
  language: "en",
  picture: null,
  points: 2,
  set: null,
  skillId: null,
};

function id(last: number) {
  return `0190f3c4-0000-7000-8000-0000000001${String(last).padStart(2, "0")}`;
}

const choice: GivenQuestion = {
  ...base,
  content: {
    context: null,
    fixedOrder: false,
    image: null,
    options: ["a cart", "a kite", "a drum", "a boat"].map((text, index) => ({
      isCorrect: index === 0,
      misconception: null,
      reason: `Because of ${text}`,
      text,
    })),
    question: "Which one rolls?",
    select: 1,
    visual: null,
  },
  format: "multipleChoice",
  id: id(1),
};

const trueFalse: GivenQuestion = {
  ...base,
  content: {
    context: null,
    image: null,
    isTrue: false,
    misconception: null,
    reason: "It sinks.",
    statement: "A stone floats.",
    visual: null,
  },
  format: "trueFalse",
  id: id(2),
};

const pairs: GivenQuestion = {
  ...base,
  content: {
    pairs: [
      { left: "cow", right: "calf" },
      { left: "dog", right: "puppy" },
      { left: "cat", right: "kitten" },
    ],
    question: "Match each animal to its young.",
    reason: "Each has its own name.",
  },
  format: "matchPairs",
  id: id(3),
};

const steps: GivenQuestion = {
  ...base,
  content: {
    question: "Put the seed's life in order.",
    reason: "Roots come first.",
    steps: ["seed", "root", "leaf", "flower"],
  },
  format: "order",
  id: id(4),
};

const numeric: GivenQuestion = {
  ...base,
  content: {
    context: null,
    entry: { kind: "number", places: null },
    math: {
      answer: 12,
      commonMistakes: [{ expression: "a + b", misconception: "adds", reason: "It adds." }],
      solution: "a * b",
      steps: [{ expression: "a * b", text: "Multiply" }],
      tolerance: { kind: "absolute", value: 0 },
      unit: null,
      variables: [
        { max: 9, min: 2, name: "a", step: 1, unit: null, value: 3 },
        { max: 9, min: 2, name: "b", step: 1, unit: null, value: 4 },
      ],
    },
    otherSolutions: [],
    question: "How many in {a} rows of {b}?",
  },
  format: "numeric",
  id: id(5),
};

const typed: GivenQuestion = {
  ...base,
  content: {
    acceptedAnswers: ["evaporation"],
    context: null,
    image: null,
    keyPoints: ["names evaporation"],
    question: "What turns a puddle into vapor?",
    sampleAnswer: "Evaporation",
    visual: null,
  },
  format: "typed",
  id: id(6),
};

const questions = [choice, trueFalse, pairs, steps, numeric, typed];

function makeContent() {
  return {
    questions,
    versions: Object.fromEntries(
      ["A", "B"].map((letter) => [letter, makeVersion({ assignmentId, letter, questions })]),
    ),
  };
}

/** The right answer as a student of this version sees it on the page. */
function answerAsShown(question: GivenQuestion, choices: readonly number[]): QuestionAnswer {
  switch (question.format) {
    case "multipleChoice":
      return { selectedIndex: choices.indexOf(0) };
    case "trueFalse":
      return { selectedIndex: choices.indexOf(1) };
    case "matchPairs":
      return { matches: question.content.pairs.map((_, index) => choices.indexOf(index)) };
    case "order":
      return { order: question.content.steps.map((_, index) => choices.indexOf(index)) };
    case "numeric":
      return { number: 12 };
    case "essay":
    case "spoken":
    case "typed":
      return { text: "evaporation" };
    default:
      throw new Error("Unknown question format.");
  }
}

function grade(question: GivenQuestion, answer: QuestionAnswer | null) {
  const { verdict } = gradeQuestion({ answer, question });
  return { points: getQuestionPoints({ question, verdict }), verdict };
}

function withVersionA(first: object, rest: object[]) {
  return { questions, versions: Object.fromEntries([["A", [first, ...rest]]]) };
}

describe("what was given", () => {
  it.each(["A", "B"])("grades the same right answers in version %s", (letter) => {
    const content = readAssignmentContent({ content: makeContent(), kind: "test" });

    const verdicts = content.versions[letter]?.map(({ choices, questionId }) => {
      const question = content.questions.find((item) => item.id === questionId);

      if (!question) {
        throw new Error("Expected the question.");
      }

      const shown = answerAsShown(question, choices);

      return gradeQuestion({
        answer: readShownAnswer({ answer: shown, choices, question }),
        question,
      }).verdict;
    });

    expect(verdicts).toStrictEqual(questions.map(() => "right"));
  });

  it("moves the choices and the questions between versions, and lays one out the same way twice", () => {
    const { versions } = makeContent();

    expect(versions.A?.map((item) => item.questionId)).toStrictEqual(
      questions.map(({ id: key }) => key),
    );

    expect(versions.B?.map((item) => item.questionId)).not.toStrictEqual(
      versions.A?.map((item) => item.questionId),
    );

    expect(makeContent().versions).toStrictEqual(versions);
  });

  it("keeps the questions about one passage together", () => {
    const set = {
      count: 2,
      id: id(50),
      kind: "text" as const,
      listening: null,
      position: 0,
      source: null,
      text: "A short text.",
      title: null,
      visual: null,
    };

    const withSet = [
      choice,
      { ...trueFalse, set },
      { ...typed, set: { ...set, position: 1 } },
      pairs,
    ];

    for (const letter of ["B", "C", "D", "E"]) {
      const order = makeVersion({ assignmentId, letter, questions: withSet }).map(
        ({ questionId }) => questionId,
      );

      expect(order.indexOf(typed.id)).toBe(order.indexOf(trueFalse.id) + 1);
    }
  });

  it("says what code can't, and never calls a blank wrong", () => {
    expect(grade(typed, { text: "the sun drinks it" })).toStrictEqual({
      points: null,
      verdict: "waiting",
    });

    expect(grade(typed, { text: "  " })).toStrictEqual({ points: 0, verdict: "notAnAnswer" });
    expect(grade(choice, null)).toStrictEqual({ points: 0, verdict: "notAnAnswer" });
    expect(grade(choice, { selectedIndex: 9 })).toStrictEqual({ points: 0, verdict: "wrong" });

    expect(grade({ ...choice, everyoneGetsPoints: true }, { selectedIndex: 1 })).toStrictEqual({
      points: 2,
      verdict: "wrong",
    });
  });

  it("shows a question without anything that gives its answer away", () => {
    const shown = questions.map((question) =>
      showQuestion({ choices: [3, 1, 0, 2].slice(0, 4), question }),
    );

    const recording = showQuestion({
      choices: [],
      question: {
        ...typed,
        set: {
          count: 1,
          id: id(51),
          kind: "audio",
          listening: {
            audio: { durationMs: 4000, url: "https://example.com/puddle.mp3" },
            plays: 2,
            task: null,
            title: null,
            transcript: [{ speaker: "A", text: "It is called evaporation." }],
          },
          position: 0,
          source: null,
          text: null,
          title: null,
          visual: null,
        },
      },
    });

    const words = JSON.stringify([...shown, recording]);

    expect(words).not.toMatch(/isCorrect|isTrue|reason|Because|sinks|evaporation|commonMistakes/iu);
    expect(words).toContain("How many in 3 rows of 4?");
  });

  it("refuses a version that doesn't fit its questions", () => {
    const { versions } = makeContent();
    const [first, ...rest] = versions.A ?? [];

    if (!first) {
      throw new Error("Expected a first question.");
    }

    const broken = [
      withVersionA({ ...first, choices: [0, 0, 1, 2] }, rest),
      withVersionA(first, [first]),
      withVersionA({ ...first, questionId: id(99) }, []),
      { questions, versions: Object.fromEntries([["B", versions.B]]) },
    ];

    expect(
      broken.map((content) => assignmentContentSchemas.test.safeParse(content).success),
    ).toStrictEqual([false, false, false, false]);

    expect(assignmentContentSchemas.test.safeParse(withVersionA(first, rest)).success).toBe(true);
  });
});
