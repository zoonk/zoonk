import "server-only";
import { getExampleTargetLanguage } from "@/components/demo/demo-certificate-story";
import {
  type MockReviewEntry,
  type MockSectionView,
} from "@zoonk/core/exams/mocks/mock-view-contract";
import { type LevelTestResult } from "@zoonk/core/language/level-test/level-test-contract";
import { type TestOutRecord } from "@zoonk/learn/questions/test-out-run";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getFormattingLocale } from "@zoonk/utils/locale";
import { getExtracted } from "next-intl/server";

/** The language level test's result: the levels it found, what it skipped and the first lesson left. */
export type DemoLevelStory = { result: LevelTestResult; targetLanguage: string };

/** What a test-out ends on: every answer right, and the lessons of a part the learner already knew skipped. */
export type DemoTestOutStory = TestOutRecord;

export function getTestOutStory(): DemoTestOutStory {
  return {
    answered: 10,
    changeId: null,
    correct: 10,
    passed: true,
    skippedLessons: 12,
    total: 10,
    undone: false,
  };
}

export type DemoReviewStory = { review: MockReviewEntry[]; sections: MockSectionView[] };

export async function getLevelStory(): Promise<DemoLevelStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  return {
    result: {
      attemptId: null,
      changeId: null,
      finishedAt: "2026-11-18T18:30:00.000Z",
      lessonsSkipped: 38,
      levelsSkipped: ["A1", "A2"],
      nextLesson: {
        id: "00000000-0000-4000-8000-0000000005a1",
        title: t({
          description: "A lesson's title in an example study plan on a public page.",
          message: "Asking for directions",
        }),
      },
      ranges: { listening: { high: "B1", low: "A2" }, reading: { high: "B1", low: "B1" } },
    },
    targetLanguage: getExampleTargetLanguage(locale),
  };
}

/** How many questions the example mock's review lists. */
const REVIEWED = 3;

function entry(
  position: number,
  fields: Pick<
    MockReviewEntry,
    "correctAnswer" | "explanation" | "learnerAnswer" | "outcome" | "question"
  >,
): MockReviewEntry {
  return {
    area: null,
    citation: null,
    context: null,
    format: "multipleChoice",
    image: null,
    itemId: `00000000-0000-4000-8000-0000000006a${position}`,
    number: position,
    options: null,
    seconds: 0,
    section: 0,
    set: null,
    topic: null,
    total: REVIEWED,
    // Every example answer was marked as a guess, so the guess that went right shows beside the miss.
    unsure: true,
    visual: null,
    ...fields,
  };
}

/** The numbers of the review's questions: percent change, a price rise and a discount. */
const QUESTIONS = {
  grown: 0.25,
  guessed: 0.2,
  jacket: 100,
  newPrice: 44,
  price: 40,
  rise: 0.1,
  town: { after: 50_000, before: 40_000 },
};

/** The questions a review lists for a mock on percents (an exam) or on linear algebra (a class). */
type ReviewSubject = "linearAlgebra" | "percent";

async function getPercentReview(): Promise<MockReviewEntry[]> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);
  const percent = new Intl.NumberFormat(getFormattingLocale(locale), { style: "percent" });
  const number = new Intl.NumberFormat(getFormattingLocale(locale));

  return [
    entry(1, {
      correctAnswer: percent.format(QUESTIONS.grown),
      explanation: t({
        description:
          "Why an answer is right, in an example practice exam's review on a public page.",
        message: "The change, 10,000, divided by where it started, 40,000.",
      }),
      learnerAnswer: percent.format(QUESTIONS.guessed),
      outcome: "wrong",
      question: t({
        description:
          "An example exam question on a public page, in a short lesson a visitor can try.",
        message: "A town grows from {from} to {to} people. By what percent did it grow?",
        values: {
          from: number.format(QUESTIONS.town.before),
          to: number.format(QUESTIONS.town.after),
        },
      }),
    }),
    entry(2, {
      correctAnswer: number.format(QUESTIONS.newPrice),
      explanation: null,
      learnerAnswer: number.format(QUESTIONS.newPrice),
      outcome: "right",
      question: t({
        description:
          "An example review question on a public page, from an earlier lesson on percents.",
        message: "A shirt costs {price} and its price goes up {rise}. What does it cost now?",
        values: { price: number.format(QUESTIONS.price), rise: percent.format(QUESTIONS.rise) },
      }),
    }),
    entry(3, {
      correctAnswer: number.format(QUESTIONS.jacket),
      explanation: null,
      learnerAnswer: number.format(QUESTIONS.jacket),
      outcome: "right",
      question: t({
        description: "An example exam question that a learner later got right, on a public page.",
        message: "A jacket costs 80 after a 20% discount. What did it cost before?",
      }),
    }),
  ];
}

async function getLinearAlgebraReview(): Promise<MockReviewEntry[]> {
  const t = await getExtracted("marketing");

  const size = t({
    description:
      "The size of a matrix with 2 rows and 4 columns, as an answer in an example linear algebra practice exam on a public page.",
    message: "2 × 4",
  });

  const no = t({
    description:
      "[pass-option] An answer in an example linear algebra practice exam on a public page.",
    message: "No",
  });

  return [
    entry(1, {
      correctAnswer: "2",
      explanation: t({
        description:
          "Why an answer is right, in an example linear algebra practice exam's review on a public page.",
        message: "Multiply the main diagonal and subtract the other one: 2 × 3 − 1 × 4 = 2.",
      }),
      learnerAnswer: "10",
      outcome: "wrong",
      question: t({
        description:
          "An example question in a linear algebra class's practice exam, on a public page.",
        message: "What is the determinant of the matrix with rows (2, 1) and (4, 3)?",
      }),
    }),
    entry(2, {
      correctAnswer: size,
      explanation: null,
      learnerAnswer: size,
      outcome: "right",
      question: t({
        description:
          "An example question in a linear algebra class's practice exam, on a public page.",
        message: "A 2 × 3 matrix times a 3 × 4 matrix gives a matrix of what size?",
      }),
    }),
    entry(3, {
      correctAnswer: no,
      explanation: null,
      learnerAnswer: no,
      outcome: "right",
      question: t({
        description:
          "An example question in a linear algebra class's practice exam, on a public page.",
        message: "Can three vectors in a plane be linearly independent?",
      }),
    }),
  ];
}

/** A mock's questions, as its review lists them: what was asked, the answer given and the right one. */
export async function getMockReviewStory(subject: ReviewSubject): Promise<DemoReviewStory> {
  return {
    review: subject === "percent" ? await getPercentReview() : await getLinearAlgebraReview(),
    sections: [
      {
        breakAfterMinutes: null,
        colorKey: null,
        essays: 0,
        index: 0,
        minutes: 60,
        name: null,
        navigation: null,
        questions: REVIEWED,
        status: "done",
        tools: null,
      },
    ],
  };
}
