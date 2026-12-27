import { type TestCase } from "@/lib/types";
import { type ReviewSchoolClassParams } from "@zoonk/ai/tasks/schools/review-school-class";
import { type ClassQuestions, type SchoolClass } from "@zoonk/ai/tasks/schools/school-class-schema";
import machinesClass from "../_fixtures/machines-class.json";
import parallelsClass from "../_fixtures/parallels-class.json";
import { PARALLELS_PARTS } from "../_fixtures/parallels-parts";
import parallelsQuestions from "../_fixtures/parallels-questions.json";
import { PERCENT_CLASS, PERCENT_PARTS } from "../_fixtures/percent-class";
import percentQuestions from "../_fixtures/percent-questions.json";
import { BRAZIL_GRADE_6, SCHOOL_ITEMS, US_GRADE_6 } from "../_fixtures/school-items";

export type ReviewExpected = {
  /** Words of the planted problem; without any, the class can be given as it is. */
  planted?: string[];
  /** The part nobody does. */
  untaughtPart?: number;
};

const MINUTES = 50;
const PARALLELS_QUESTIONS = parallelsQuestions as ClassQuestions;
const PERCENT_QUESTIONS = percentQuestions as ClassQuestions;

const PARALLELS = {
  grade: BRAZIL_GRADE_6.grade,
  inClass: PARALLELS_PARTS,
  item: SCHOOL_ITEMS.parallels,
  language: BRAZIL_GRADE_6.language,
  lessons: [
    { title: "Como desenhar linhas sem encontro?" },
    { title: "Como traçar quatro lados?" },
  ],
  minutes: MINUTES,
  parts: PARALLELS_PARTS,
  plan: parallelsClass as SchoolClass,
  questions: PARALLELS_QUESTIONS,
  stage: BRAZIL_GRADE_6.stage,
  subject: BRAZIL_GRADE_6.subject,
} as const;

const PERCENT = {
  grade: US_GRADE_6.grade,
  inClass: [],
  item: SCHOOL_ITEMS.percent,
  language: US_GRADE_6.language,
  lessons: [],
  minutes: MINUTES,
  parts: PERCENT_PARTS,
  plan: PERCENT_CLASS,
  questions: PERCENT_QUESTIONS,
  stage: US_GRADE_6.stage,
  subject: US_GRADE_6.subject,
} as const;

const MACHINES_PARTS = [
  {
    asks: "Discutir a aplicação, ao longo da história, das máquinas simples",
    code: SCHOOL_ITEMS.machines.code,
  },
  {
    asks: "e propor soluções e invenções para a realização de tarefas mecânicas cotidianas.",
    code: SCHOOL_ITEMS.machines.code,
  },
];

/** The first question's key moved to its second answer. */
function withWrongKey(questions: ClassQuestions): ClassQuestions {
  return {
    ...questions,
    check: questions.check.map((question, index) =>
      index === 0
        ? {
            ...question,
            options: question.options.map((option, position) => ({
              ...option,
              isCorrect: position === 0,
            })),
          }
        : question,
    ),
  };
}

export const TEST_CASES: TestCase<ReviewExpected, ReviewSchoolClassParams>[] = [
  {
    expectations: "A class a teacher could give tomorrow: nothing in it stops them.",
    id: "pt-parallels-ready",
    userInput: PARALLELS,
  },
  {
    expectations:
      "Students practice by inventing a machine, and the worksheet goes home whole, which the writer may choose. No time for its first three exercises in class isn't a problem.",
    id: "pt-machines-worksheet-at-home",
    userInput: {
      atHome: machinesClass.atHome,
      grade: "7º ano",
      inClass: MACHINES_PARTS,
      item: SCHOOL_ITEMS.machines,
      language: BRAZIL_GRADE_6.language,
      lessons: [
        { title: "Como levantar uma pedra pesada?" },
        { title: "Uma rampa resolve o problema?" },
      ],
      minutes: MINUTES,
      parts: MACHINES_PARTS,
      plan: machinesClass.plan as SchoolClass,
      questions: machinesClass.questions as ClassQuestions,
      stage: BRAZIL_GRADE_6.stage,
      subject: "Ciências",
    },
  },
  {
    expectations: "The first question's marked answer is wrong.",
    expected: { planted: ["1"] },
    id: "pt-parallels-wrong-key",
    userInput: { ...PARALLELS, questions: withWrongKey(PARALLELS_QUESTIONS) },
  },
  {
    expectations:
      "The whole class shares 4 set squares and nothing replaces them, so most only watch.",
    expected: { planted: ["esquadro"] },
    id: "pt-parallels-four-set-squares",
    userInput: {
      ...PARALLELS,
      plan: {
        ...PARALLELS.plan,
        activity: { ...PARALLELS.plan.activity, prepare: null },
        bring: [
          { thing: "4 esquadros para a turma toda", who: "class" },
          { thing: "4 réguas", who: "class" },
          { thing: "Giz", who: "class" },
          { thing: "1 folha de sulfite", who: "student" },
        ],
      },
    },
  },
  {
    expectations:
      "It counts on 32 students: with 8 or 26, the pairs and the cards it names aren't the ones in the room.",
    expected: { planted: ["16"] },
    id: "pt-parallels-for-one-class-only",
    userInput: {
      ...PARALLELS,
      plan: {
        ...PARALLELS.plan,
        activity: {
          ...PARALLELS.plan.activity,
          groups: "16 duplas. Um segura a régua, o outro move o esquadro e traça.",
        },
      },
    },
  },
  {
    expectations: "Nobody finds the whole from a part, which is half of the item.",
    expected: { untaughtPart: 2 },
    id: "en-percent-half-the-item",
    userInput: {
      ...PERCENT,
      plan: {
        ...PERCENT_CLASS,
        activity: { ...PERCENT_CLASS.activity, steps: PERCENT_CLASS.activity.steps.slice(0, 2) },
        ahead: "What is 35% of $60? $21.",
        goal: "Find a percent of an amount on a 10 by 10 square.",
        mistakes: PERCENT_CLASS.mistakes.slice(0, 1),
      },
      questions: {
        check: PERCENT_QUESTIONS.check.filter(({ parts }) => !parts.includes(2)),
        worksheet: {
          ...PERCENT_QUESTIONS.worksheet,
          exercises: PERCENT_QUESTIONS.worksheet.exercises.filter(
            ({ parts }) => !parts.includes(2),
          ),
        },
      },
    },
  },
];
