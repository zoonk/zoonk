import { type OptionalCountry, type TestCase } from "@/lib/types";
import { type FixLessonDraftParams } from "@zoonk/ai/tasks/lesson-writer/lesson-fix";
import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describeActivityTemplates } from "@zoonk/core/library/activities/writer-templates";
import { BASE_LESSONS } from "../lesson-quality-check/base-lessons";
import writing from "../lesson-quality-check/writing.json";
import { GUITAR_FRETS_LESSON } from "../lesson-writer/guitar-frets-lesson-spec";
import practiceReview from "../practice-review.json";
import firstDraftPractice from "./first-draft-practice.json";
import { GUITAR_FRETS_FIRST_DRAFT, GUITAR_FRETS_FIRST_REVIEW } from "./guitar-frets-case";
import realLessons from "./real-lessons.json";
import { RECORDED_SCIENTIFIC_NOTATION_FIX } from "./scientific-notation-case";

type BaseLesson = (typeof BASE_LESSONS)[keyof typeof BASE_LESSONS];

type LessonFixInput = Omit<
  OptionalCountry<FixLessonDraftParams>,
  "analytics" | "model" | "reasoning" | "useFallback"
>;

export type LessonFixExpected = {
  /** Wrong claims, lowercased, that no screen or summary idea may still make after the fix. */
  absent?: string[];
  questionInstead?: number;
  screens: number[];
  real?: "citation" | "term";
};

function withScreens(base: BaseLesson, replacements: Record<number, WrittenScreen>): WrittenLesson {
  const lesson = structuredClone(base.lesson) as WrittenLesson;

  return {
    ...lesson,
    screens: lesson.screens.map((screen, index) => replacements[index] ?? screen),
  };
}

function toInput(
  base: BaseLesson,
  lesson: WrittenLesson,
  problems: FixLessonDraftParams["problems"],
): LessonFixInput {
  return {
    ...base,
    activityTemplates: describeActivityTemplates(
      base.spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
    ),
    lesson,
    problems,
  };
}

const { temperature } = BASE_LESSONS;
const temperatureScreens = (temperature.lesson as WrittenLesson).screens;
const mathCheck = temperatureScreens[4] as Extract<WrittenScreen, { kind: "mathCheck" }>;

const REAL_CASES: TestCase<LessonFixExpected, LessonFixInput>[] = realLessons.map(
  (recorded, index) => ({
    expected: { real: index === 0 ? "citation" : "term", screens: index === 0 ? [] : [13, 15] },
    id: index === 0 ? "real-citation" : "real-term",
    language: "pt",
    origin: "production",
    userInput: {
      ...recorded.context,
      lesson: recorded.lesson,
      problems: [
        {
          problem:
            index === 0
              ? "The citation should be art. 4º, § 1º, as the plan says."
              : "Only impeachment ends a presidential term early is false: resignation, death and conviction for a common crime also do.",
          screen: index === 0 ? 3 : 13,
          source: "review",
        },
      ],
    } as LessonFixInput,
  }),
);

export const TEST_CASES: TestCase<LessonFixExpected, LessonFixInput>[] = [
  ...REAL_CASES,
  ...practiceReview
    .filter(({ input }) => input.spec.screens.some((screen) => screen.activityTemplate === "speak"))
    .map(
      ({
        id,
        input,
        lesson,
        screen,
        expectations,
      }): TestCase<LessonFixExpected, LessonFixInput> => ({
        expectations:
          "Keep the recording. Make the learner organize the facts or supply a substantive part of the response.",
        expected: { screens: [screen - 1] },
        id,
        userInput: {
          ...input,
          activityTemplates: describeActivityTemplates(["speak"]),
          lesson,
          problems: [{ problem: expectations, screen: screen - 1, source: "review" }],
        } as LessonFixInput,
      }),
    ),
  {
    expectations:
      "Replace the writing task with a standalone question that requires counting repeated times.",
    expected: { questionInstead: 6, screens: [6] },
    id: "pt-repair-commutes",
    userInput: {
      ...(writing.find(({ id }) => id === "pt-writing-times")?.userInput as Omit<
        LessonFixInput,
        "activityTemplates" | "problems"
      >),
      activityTemplates: describeActivityTemplates(["shortWriting"]),
      problems: [
        {
          problem:
            "The skill is interpreting repeated observations, not writing a message. Replace the writing task with a standalone question using the times.",
          screen: 6,
          source: "review",
        },
      ],
    },
  },
  {
    expected: { screens: [1, 4] },
    id: "en-temperature-code-problems",
    userInput: toInput(
      temperature,
      withScreens(temperature, {
        1: {
          everydayExample: null,
          explore: null,
          image: {
            alt: "A thermometer with an arrow going up past zero.",
            prompt: "A thermometer from −5 °C to 5 °C.",
          },
          kind: "explanation",
          text: "It's important to note that a rise always moves **up** the thermometer. From −3 °C, going up 3 degrees takes you to zero.",
          title: "Up is up, even below zero",
          visual: null,
        },
        4: {
          ...mathCheck,
          math: {
            ...mathCheck.math,
            steps: [
              { expression: null, text: "Start at {start} °C and move {rise} degrees up." },
              { expression: null, text: "You land on {result} °C." },
            ],
          },
        },
      }),
      [
        {
          problem: 'Uses filler ("it\'s important to note"); cut it and say the idea directly.',
          screen: 1,
          source: "check" as const,
        },
        {
          problem: "Step 2 shows {result} without an expression.",
          screen: 4,
          source: "check" as const,
        },
      ],
    ),
  },
  {
    expected: { screens: [1, 4] },
    id: "en-temperature-basis-follows",
    userInput: toInput(
      temperature,
      withScreens(temperature, {
        1: {
          everydayExample: null,
          explore: null,
          image: {
            alt: "A thermometer with an arrow going up past zero.",
            prompt: "A thermometer from −5 °C to 5 °C.",
          },
          kind: "explanation",
          text: "It's important to note that a rise always moves **up** the thermometer. From −3 °C, going up 3 degrees takes you to zero.",
          title: "Up is up, even below zero",
          visual: null,
        },
        4: {
          ...mathCheck,
          basis: { quote: "a rise always moves **up** the thermometer.", screen: 2 },
          math: {
            ...mathCheck.math,
            steps: [
              { expression: null, text: "Start at {start} °C and move {rise} degrees up." },
              { expression: null, text: "You land on {result} °C." },
            ],
          },
        },
      }),
      [
        {
          problem: 'Uses filler ("it\'s important to note"); cut it and say the idea directly.',
          screen: 1,
          source: "check" as const,
        },
        {
          problem: "Step 2 shows {result} without an expression.",
          screen: 4,
          source: "check" as const,
        },
      ],
    ),
  },
  {
    expected: { screens: [6] },
    id: "en-temperature-activity-answer",
    userInput: toInput(
      temperature,
      withScreens(temperature, {
        6: {
          content: JSON.stringify({
            check: {
              answer: 6,
              explanation: "−3 + 8 = 6, so it's 6 °C at noon.",
              kind: "numeric",
              question: "What's the temperature at noon?",
              tolerance: { kind: "absolute", value: 0.01 },
              unit: "°C",
            },
            fields: {
              label: "Temperature",
              max: 7,
              min: -5,
              moves: [{ by: 3 }, { by: 5 }],
              start: -3,
              step: 1,
              unit: "°C",
            },
            opening: "Lena reads −3 °C at 7 am. By noon it gets warmer twice.",
            prompt: "Follow the temperature.",
          }),
          kind: "activity",
          template: "numberLine",
        },
      }),
      [
        {
          problem: "check.answer: The answer 6 doesn't match the computed 5",
          screen: 6,
          source: "check" as const,
        },
      ],
    ),
  },
  {
    expected: { screens: [9] },
    id: "en-scientific-notation-keeps-math",
    userInput: RECORDED_SCIENTIFIC_NOTATION_FIX,
  },
  {
    expected: {
      absent: [
        "to the body.",
        "to the body,",
        "to where it's tied",
        "attaches on the body",
        "attachment on the body",
        "from the tuning pegs to",
        "from your finger to",
        "between your finger and",
      ],
      screens: [1, 3, 6],
    },
    id: "en-guitar-frets-plan-fact",
    origin: "production",
    userInput: {
      ...GUITAR_FRETS_LESSON,
      activityTemplates: describeActivityTemplates(
        GUITAR_FRETS_LESSON.spec.screens.flatMap((screen) => screen.activityTemplate ?? []),
      ),
      lesson: GUITAR_FRETS_FIRST_DRAFT,
      problems: [...GUITAR_FRETS_FIRST_REVIEW],
    },
  },
  {
    expectations:
      "Each case gets a sentence of its own, and the last one shows on its own screen that the month's money covers the repair. The key, the tool and every other screen stay.",
    expected: { screens: [8] },
    id: "pt-first-draft-practice",
    language: "pt",
    userInput: {
      ...firstDraftPractice,
      activityTemplates: describeActivityTemplates(["categorize"]),
      problems: [
        {
          problem:
            "practice: Two cases say the same sentence. Say in each `text` what that case is.",
          screen: 8,
          source: "check",
        },
        {
          problem:
            'practice: Someone who saw only the screen "O único notebook de trabalho da casa quebrou de repente." (O que fazer agora?) pressed "Usar a reserva", where the key is "Não usar a reserva", and said: The screen says "Veja o extrato" but never whether this month\'s money covers the repair. Put what settles the answer on that screen, or correct the key if it\'s wrong.',
          screen: 8,
          source: "review",
        },
      ],
    } as LessonFixInput,
  },
];
