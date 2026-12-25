import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { citation } from "./exams";

const FORMATS_QUICK_QUESTIONS = 3;

export const FORMATS_QUESTIONS = FORMATS_QUICK_QUESTIONS + 3;

const SEVERAL_PICKS = {
  context: null,
  fixedOrder: true,
  options: [
    { isCorrect: true, misconception: null, reason: "2 + 2 is 4.", text: "2 + 2 = 4" },
    { isCorrect: true, misconception: null, reason: "3 × 3 is 9.", text: "3 × 3 = 9" },
    { isCorrect: false, misconception: "Adds one", reason: "5 − 1 is 4.", text: "5 − 1 = 5" },
    { isCorrect: false, misconception: "Halves", reason: "8 ÷ 2 is 4.", text: "8 ÷ 2 = 3" },
  ],
  question: "Which of these are true?",
  select: "all",
};

const FRACTION = {
  context: null,
  entry: { kind: "fraction", places: null },
  math: {
    answer: 2 / 3,
    commonMistakes: [
      { expression: "eaten / slices", misconception: "Eaten share", reason: "That's eaten." },
    ],
    solution: "(slices - eaten) / slices",
    steps: [],
    tolerance: { kind: "absolute", value: 0.005 },
    unit: null,
    variables: [
      { max: 3, min: 3, name: "slices", step: 1, unit: null, value: 3 },
      { max: 1, min: 1, name: "eaten", step: 1, unit: null, value: 1 },
    ],
  },
  otherSolutions: [],
  question: "A pizza has {slices} slices and you eat {eaten}. What share is left?",
};

const WORD = {
  acceptedAnswers: ["prime"],
  context: null,
  keyPoints: ["Names a prime number"],
  question: "A number whose only divisors are 1 and itself is called ____.",
  sampleAnswer: "prime",
};

export async function createFormatsExamGoal(userId: string) {
  const [blueprint, skill] = await Promise.all([
    examBlueprintFixture({
      name: "Formats Test",
      structure: {
        formats: [
          {
            citation,
            description: "One option correct",
            kind: "multipleChoice",
            options: null,
            share: FORMATS_QUICK_QUESTIONS / FORMATS_QUESTIONS,
          },
          {
            citation,
            description: "One or more options correct",
            kind: "multipleChoice",
            options: null,
            partialCredit: "perOption",
            select: "all",
            share: 1 / FORMATS_QUESTIONS,
          },
          {
            citation,
            description: "A fraction or a decimal",
            entry: { kind: "fraction", places: null },
            kind: "numeric",
            options: null,
            share: 1 / FORMATS_QUESTIONS,
          },
          {
            citation,
            description: "A word",
            kind: "shortAnswer",
            options: null,
            share: 1 / FORMATS_QUESTIONS,
          },
        ],
        mock: {
          adaptive: false,
          citations: [],
          order: null,
          scoring: { description: "", method: "raw" },
          sections: [
            {
              day: null,
              kind: "objective",
              minutes: 12,
              name: "Paper 1",
              questions: FORMATS_QUESTIONS,
            },
          ],
          timeLimitMinutes: 12,
          totalQuestions: FORMATS_QUESTIONS,
        },
        rules: [],
        subjects: [
          { citation, name: "Paper 1", questions: FORMATS_QUESTIONS, topics: [], weight: null },
        ],
      },
    }),
    skillFixture({ name: `Paper 1 ${randomUUID()}` }),
    db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: userId, status: "active" })
      .returning()
      .then(foundRow),
  ]);

  const goal = await goalFixture({
    examBlueprintId: blueprint.id,
    kind: "exam",
    timezone: "UTC",
    userId,
  });

  const plan = await planFixture({
    goalId: goal.id,
    graph: {
      skills: [
        {
          area: "Paper 1",
          lessons: 1,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        },
      ],
    },
  });

  const item = (content: object, format: "multipleChoice" | "numeric" | "typed") =>
    itemFixture({
      content,
      examBlueprintId: blueprint.id,
      format,
      mockOnly: true,
      skillId: skill.id,
    });

  const [picks, number, word] = await Promise.all([
    item(SEVERAL_PICKS, "multipleChoice"),
    item(FRACTION, "numeric"),
    item(WORD, "typed"),
    planItemFixture({ kind: "lesson", planId: plan.id, position: 0, skillId: skill.id }),
    ...Array.from({ length: FORMATS_QUICK_QUESTIONS }, () =>
      item(choiceItemContent(), "multipleChoice"),
    ),
  ]);

  return { goal, itemIds: { number: number.id, picks: picks.id, word: word.id } };
}
