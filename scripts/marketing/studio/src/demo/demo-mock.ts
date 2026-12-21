import "server-only";
import { type ExampleSet } from "@/lib/public/examples/example-set";
import { getExampleSet } from "@/lib/public/examples/get-example-set";
import { type GradedMockAnswer, analyzeMock } from "@zoonk/core/exams/mocks/mock-analysis";
import { type MockVerdict, type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { getMockVerdict } from "@zoonk/core/exams/mocks/mock-verdict";
import { getExtracted } from "next-intl/server";

type MockSection = NonNullable<ExampleSet["exam"]["mock"]>["sections"][number];

export type DemoMockStory = {
  counts: MockView["scoreNotes"]["counts"];
  result: NonNullable<MockView["result"]>;
  title: string;
  verdict: MockVerdict;
};

async function getPracticeSections(): Promise<readonly MockSection[]> {
  const t = await getExtracted("marketing");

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

  return [
    { correct: 19, name: language, questions: 22 },
    { correct: 12, name: math, questions: 22 },
  ];
}

function answersFor({ section, wrongPenalty }: { section: MockSection; wrongPenalty: number }) {
  return Array.from({ length: section.questions }, (_, index): GradedMockAnswer => ({
    area: section.name,
    credit: index < section.correct ? 1 : 0,
    durationMs: 60_000,
    flagged: false,
    irtItem: { difficulty: 0, discrimination: 1, guessing: 0 },
    marking: { part: null, points: 1, wrongPenalty },
    outcome: index < section.correct ? "right" : "wrong",
    section: 0,
    skill: { id: section.name, name: section.name },
    timedOut: false,
  }));
}

export async function getMockStory(practice?: MockSection): Promise<DemoMockStory> {
  const [t, { exam }] = await Promise.all([getExtracted("marketing"), getExampleSet()]);
  const sections = practice ? [practice] : (exam.mock?.sections ?? (await getPracticeSections()));
  const wrongPenalty = practice ? 0 : (exam.mock?.wrongPenalty ?? 0);
  const net = wrongPenalty > 0;
  const answers = sections.flatMap((section) => answersFor({ section, wrongPenalty }));

  const result = analyzeMock({
    answers,
    conditions: {
      day: 1,
      examQuestions: answers.length,
      fullLength: true,
      marking: net
        ? { items: {}, maxPoints: answers.length, parts: [], totalMinimum: null }
        : undefined,
      partialCredit: "allOrNothing",
      purpose: "planned",
      reused: 0,
      scoring: net ? "net" : "raw",
      sections: [],
      shape: null,
      startTime: null,
      timeZone: "UTC",
      timedOutSections: [],
      wrongPenalty,
    },
    minutesUsed: answers.length,
    preparation: null,
    previous: null,
  });

  return {
    counts: net ? "points" : "rightAnswers",
    result: { ...result, areas: result.areas.map((area) => ({ ...area, colorKey: "general" })) },
    title: t({
      description: "The title of an example practice exam's result.",
      message: "Mock exam 2",
    }),
    verdict: getMockVerdict({ result, subjects: [] }),
  };
}
