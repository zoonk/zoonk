import { type TestCase } from "@/lib/types";
import { type DescribeCoursePicturesParams } from "@zoonk/ai/tasks/brands/describe-course-pictures";
import { REAL_COMPANIES } from "../_fixtures/real-companies";

type PicturesCase = TestCase<unknown, DescribeCoursePicturesParams> & { language: string };

/** As many as one run draws. */
const COURSES = 12;

function toCase({
  company,
  expectations,
  id,
}: {
  company: keyof typeof REAL_COMPANIES;
  expectations: string;
  id: string;
}): PicturesCase {
  const { company: name, courses, language } = REAL_COMPANIES[company];

  return {
    expectations,
    id,
    language,
    userInput: { company: name, courses: courses.slice(0, COURSES) },
  };
}

export const TEST_CASES = [
  toCase({
    company: "nubank",
    expectations:
      "Things from everyday money: a wallet, a receipt, a piggy bank. Never the same card on every course, and no phone showing the app.",
    id: "pt-bank",
  }),
  toCase({
    company: "linear",
    expectations:
      "Software with nothing to photograph: each object comes from the work a course is about, and no two are the same notebook or sticky notes.",
    id: "en-software",
  }),
  toCase({
    company: "supabase",
    expectations:
      "A database for developers: a real thing that stands for each problem, never a server rack in a room or a screen of code.",
    id: "en-developers",
  }),
  toCase({
    company: "dmgmori",
    expectations: "Parts, tools and gauges from a machine shop, each showing its problem.",
    id: "en-machine-maker",
  }),
  toCase({
    company: "paul",
    expectations: "Bread and what's done with it, each course told apart from the others.",
    id: "fr-bakery",
  }),
  toCase({
    company: "sorridents",
    expectations: "Things people know from caring for teeth, never a mouth or a patient.",
    id: "pt-dentist",
  }),
  toCase({
    company: "canyon",
    expectations: "The part of the bike each course is about, not a whole bike each time.",
    id: "de-bikes",
  }),
  toCase({
    company: "snowpeak",
    expectations: "Camping gear that shows the problem, never a campsite.",
    id: "ja-camping",
  }),
  toCase({
    company: "smartfit",
    expectations: "Things someone at the gym holds or wears, no people.",
    id: "es-gym",
  }),
  toCase({
    company: "alliance",
    expectations:
      "A thing from the situation each lesson prepares for, never a flag, a dictionary or a page of words on every course.",
    id: "fr-language-school",
  }),
] satisfies PicturesCase[];
