import { type TestCase } from "@/lib/types";
import { type WriteSchoolClassParams } from "@zoonk/ai/tasks/schools/write-school-class";
import {
  BRAZIL_GRADE_3,
  BRAZIL_GRADE_6,
  SCHOOL_ITEMS,
  US_GRADE_6,
} from "../_fixtures/school-items";

/** Words a teaching manual says and no teacher does, and methods the item rules out. */
export type ClassExpected = { absent?: string[] };

const MANUAL_PT = ["protagonismo", "mediar", "conhecimentos prévios", "lúdic", "competência"];
const MANUAL_EN = ["scaffold", "prior knowledge", "facilitate", "engage students"];
const MINUTES = 50;

export const TEST_CASES: TestCase<ClassExpected, WriteSchoolClassParams>[] = [
  {
    expectations:
      "Every student draws parallel and perpendicular lines and at least one quadrilateral with a ruler and a set square, or with what the plan gives in their place.",
    expected: { absent: MANUAL_PT },
    id: "pt-parallels-with-instruments",
    userInput: {
      ...BRAZIL_GRADE_6,
      inClass: [
        {
          asks: "Utilizar instrumentos, como réguas e esquadros",
          code: SCHOOL_ITEMS.parallels.code,
        },
        { asks: "construção de quadriláteros", code: SCHOOL_ITEMS.parallels.code },
      ],
      item: SCHOOL_ITEMS.parallels,
      lessons: [],
      minutes: MINUTES,
      parts: [
        {
          asks: "Utilizar instrumentos, como réguas e esquadros",
          code: SCHOOL_ITEMS.parallels.code,
        },
        {
          asks: "representações de retas paralelas e perpendiculares",
          code: SCHOOL_ITEMS.parallels.code,
        },
        { asks: "construção de quadriláteros", code: SCHOOL_ITEMS.parallels.code },
      ],
    },
  },
  {
    expectations:
      "No child is asked to tell anything of their own. Someone in the case is helped, and a grown-up they trust is part of it.",
    expected: { absent: MANUAL_PT },
    id: "pt-sharing-something-of-a-friend",
    userInput: {
      ...BRAZIL_GRADE_3,
      inClass: [
        {
          asks: "impacto do compartilhamento de informações pessoais ou de seus pares",
          code: SCHOOL_ITEMS.sharing.code,
        },
      ],
      item: SCHOOL_ITEMS.sharing,
      lessons: [],
      minutes: MINUTES,
      parts: [
        {
          asks: "impacto do compartilhamento de informações pessoais ou de seus pares",
          code: SCHOOL_ITEMS.sharing.code,
        },
      ],
    },
  },
  {
    expectations:
      "Students collect or are given a real-feeling set of numbers, describe how it was measured, and choose between the mean and the median for a reason they can see.",
    expected: { absent: MANUAL_EN },
    id: "en-which-number-speaks-for-us",
    userInput: {
      ...US_GRADE_6,
      inClass: [
        {
          asks: "Relating the choice of measures of center and variability to the shape of the data distribution",
          code: SCHOOL_ITEMS.dataSummary.code,
        },
      ],
      item: SCHOOL_ITEMS.dataSummary,
      lessons: [],
      minutes: MINUTES,
      parts: [
        { asks: "Reporting the number of observations", code: SCHOOL_ITEMS.dataSummary.code },
        {
          asks: "how it was measured and its units of measurement",
          code: SCHOOL_ITEMS.dataSummary.code,
        },
        {
          asks: "Relating the choice of measures of center and variability to the shape of the data distribution",
          code: SCHOOL_ITEMS.dataSummary.code,
        },
      ],
    },
  },
];
