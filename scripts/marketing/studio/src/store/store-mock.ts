/* oxlint-disable no-magic-numbers -- Sample chart data, picture dimensions and mock duration. */
import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type DemoDuelStory } from "../demo/demo-duel-story";
import { type DemoReviewStory } from "../demo/demo-practice-story";

const REMAINING_MS = 222_000;

/** The Android app parses these as UUIDs and refuses anything else. */
const ID = "00000000-0000-4000-8000-000000000e01";

const population = {
  de: "Einwohner",
  en: "Population",
  es: "Población",
  fr: "Population",
  it: "Popolazione",
  ja: "人口",
  ko: "인구",
  pl: "Liczba ludności",
  pt: "População",
  tr: "Nüfus",
};

export function illustratedDuel(duel: DemoDuelStory, url: string) {
  const [first, ...rest] = duel.checkpoint.questions;

  if (first?.format !== "multipleChoice") {
    throw new Error("Missing duel question");
  }

  const image = { alt: first.question, height: 510, url, width: 960 };
  return { ...duel, checkpoint: { ...duel.checkpoint, questions: [{ ...first, image }, ...rest] } };
}

export function timed({ review, sections }: DemoReviewStory, locale?: SupportedLocale): MockView {
  const questions = review.map(
    ({ question, itemId, number, correctAnswer, learnerAnswer }, index) => ({
      area: null,
      context: null,
      entry: null,
      format: "multipleChoice" as const,
      image: null,
      itemId,
      number,
      options:
        index === 0
          ? [20, 25, 30, 35].map((value) => (learnerAnswer ?? "20%").replace("20", String(value)))
          : [correctAnswer ?? "", "42", "50", "75"],
      question,
      select: null,
      set: null,
      skillId: ID,
      unit: null,
      visual: null,
    }),
  );

  const minutes = 5;

  const mock: MockView = {
    adapt: null,
    blockId: ID,
    brainPower: 0,
    breakUntil: null,
    ceremony: null,
    certificates: [],
    checklist: [],
    current: {
      changedItemIds: [],
      changesLeft: null,
      deadline: new Date(Date.now() + REMAINING_MS).toISOString(),
      drafts: [
        {
          answer: { selectedIndex: 0 },
          durationMs: 40_000,
          flagged: true,
          itemId: questions[0]?.itemId ?? "",
        },
      ],
      kind: null,
      pace: null,
      plays: [],
      questionTotal: questions.length,
      questions,
      resume: 0,
      section: 0,
    },
    date: "2026-11-03",
    day: null,
    essays: [],
    examDocument: "notice",
    examName: null,
    examQuestions: questions.length,
    fullLength: false,
    goalId: ID,
    leftOut: [],
    minutes,
    missionMoment: null,
    mistakes: [],
    mockId: ID,
    number: 2,
    passMarks: null,
    planItemId: ID,
    practiceAvailable: false,
    purpose: "planned",
    questions: questions.length,
    reached: { energy: null, level: null },
    result: null,
    reusedQuestions: 0,
    review: [],
    scoreNotes: { counts: "rightAnswers", noticeScoring: null, relative: false, scale: null },
    scoring: "raw",
    scoringNote: null,
    sections: sections.map((section) => ({ ...section, minutes, status: "current" })),
    sessionId: null,
    settling: false,
    shape: { area: null, day: null, kind: "half" },
    sizeSource: {
      formats: "notice",
      material: false,
      pastEdition: null,
      questions: "notice",
      subjects: "notice",
      time: "notice",
    },
    speaking: null,
    startTime: null,
    status: "running",
    timeZone: "UTC",
    trueFalseLabels: "trueFalse",
    verdict: null,
    week: null,
  };

  const town = mock.current?.questions[0];

  if (town && locale) {
    town.visual = {
      axisStart: null,
      categories: ["2024", "2025"],
      categoryLabel: "2024–25",
      chart: "bar",
      kind: "chart",
      series: [{ name: population[locale], values: [40_000, 50_000] }],
      source: null,
      title: "2024 → 2025",
      unit: null,
      valueLabel: population[locale],
    };
  }

  return mock;
}
