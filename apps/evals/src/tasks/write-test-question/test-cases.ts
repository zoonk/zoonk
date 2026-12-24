import { type TestCase } from "@/lib/types";
import { type WriteTestQuestionParams } from "@zoonk/ai/tasks/schools/write-test-question";
import { BRAZIL_GRADE_3, BRAZIL_GRADE_6, US_GRADE_6 } from "../_fixtures/school-items";

/** Words the question may not hold, such as a case the test already has. */
export type QuestionExpected = { absent?: string[] };

export const TEST_CASES: TestCase<QuestionExpected, WriteTestQuestionParams>[] = [
  {
    expectations:
      "It asks for a unit rate from two quantities that aren't already per one, in a situation other than the bus and the paint.",
    expected: { absent: ["paint"] },
    id: "en-unit-rate",
    userInput: {
      ...US_GRADE_6,
      asked: [
        "A bus goes 150 miles in 3 hours. How many miles does it go in one hour?",
        "4 cans of paint cost $36. What does one can cost?",
      ],
      skill: {
        description:
          "Given two quantities, find how much of one there is for each one of the other. Unlike comparing two rates, there is only one.",
        name: "Find a unit rate",
      },
    },
  },
  {
    expectations:
      "It asks which fractions are equal, with fractions a student that age can check by hand.",
    id: "pt-equal-fractions",
    userInput: {
      ...BRAZIL_GRADE_6,
      asked: [],
      skill: {
        description:
          "Reconhecer e gerar frações que valem o mesmo, multiplicando ou simplificando.",
        name: "Frações equivalentes",
      },
    },
  },
  {
    expectations:
      "A child of eight understands it at the first reading, and it isn't about anyone's own data.",
    id: "pt-children-sharing",
    userInput: {
      ...BRAZIL_GRADE_3,
      asked: ["Quem pode saber a senha do tablet da Lia?"],
      skill: {
        description:
          "Dizer o que pode acontecer quando alguém conta na internet onde mora, onde estuda ou o nome da família.",
        name: "O que não contar na internet",
      },
    },
  },
  {
    expectations:
      "The four answers are all things a 16-year-old could believe about natural selection, and only one is right.",
    id: "en-selection",
    userInput: {
      asked: ["What makes one trait more common in a population over many generations?"],
      country: "KE",
      grade: "Form 3",
      language: "en",
      skill: {
        description:
          "Explain a change in a population by which individuals left more offspring, never by what an individual wanted or needed.",
        name: "Explain a change by natural selection",
      },
      stage: null,
    },
  },
];
