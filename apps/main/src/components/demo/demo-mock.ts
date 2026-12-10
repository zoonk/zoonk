import "server-only";
import { getAppLocale } from "@/i18n/locale";
import { getExtracted } from "next-intl/server";

type Range = { high: number; low: number };

/** A practice exam's result: the overall range, each part's, and the answers behind them. */
export type DemoMockStory = Range & {
  answers: { blank: number; right: number; total: number };
  max: number;
  min: number;
  parts: readonly (Range & { max: number; min: number; name: string })[];
  title: string;
  verdict: { strongest: string; weakest: string };
};

/** The SAT's own scale for an English page: two sections of 200 to 800 adding up to 400 to 1600. */
const SAT = {
  math: { high: 620, low: 570, max: 800, min: 200 },
  overall: { high: 1280, low: 1180, max: 1600, min: 400 },
  reading: { high: 660, low: 610, max: 800, min: 200 },
};

const PERCENT = {
  language: { high: 82, low: 74, max: 100, min: 0 },
  math: { high: 70, low: 61, max: 100, min: 0 },
  overall: { high: 76, low: 68, max: 100, min: 0 },
};

const ANSWERS = { blank: 2, right: 31, total: 44 };

/** An estimated range on the exam's own scale, and each part's, which the page's question says it shows. */
export async function getMockStory(): Promise<DemoMockStory> {
  const [t, locale] = await Promise.all([getExtracted("marketing"), getAppLocale()]);

  const title = t({
    description: "The title of an example practice exam's result.",
    message: "Mock exam 2",
  });

  if (locale === "en") {
    const reading = "Reading and Writing";
    const math = "Math";

    return {
      ...SAT.overall,
      answers: ANSWERS,
      parts: [
        { ...SAT.reading, name: reading },
        { ...SAT.math, name: math },
      ],
      title,
      verdict: { strongest: reading, weakest: math },
    };
  }

  const language = t({
    description:
      "[exam-subject] A part of an example exam's practice result on a public page: questions on reading and the language, named as the exam names the subject of its own language (in Brazil, “Português”).",
    id: "exampleMockPartLanguage",
    message: "Language",
  });

  const math = t({
    description: "A part of an example exam's practice result on a public page: math questions.",
    message: "Math",
  });

  return {
    ...PERCENT.overall,
    answers: ANSWERS,
    parts: [
      { ...PERCENT.language, name: language },
      { ...PERCENT.math, name: math },
    ],
    title,
    verdict: { strongest: language, weakest: math },
  };
}
