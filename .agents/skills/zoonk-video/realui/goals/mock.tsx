import { numberMockQuestions } from "@repo/packages/core/src/exams/mocks/_utils/mock-sections.ts";
import {
  getQuestionSeconds,
  getSectionPace,
} from "@repo/packages/core/src/exams/mocks/mock-pace.ts";
import { BRAIN_POWER_BONUS } from "@repo/packages/core/src/sessions/brain-power.ts";
// A mock exam (/mock/[blockId]): in progress, and its result, from story.exam.mock.
import { MockScreen } from "@repo/packages/learn/src/mock/mock-screen.tsx";
import { type ComponentProps } from "react";
import { actions } from "../learn/common";
import { areaColor, story, type Lang } from "../story";
import { Learn, NOOP } from "./shell";

type Props = ComponentProps<typeof MockScreen>;
type Mock = Props["mock"];

/** The question on screen, its options worked out from the story's question. */
const QUESTION: Record<
  Lang,
  { area: string; options: string[]; picked: number | null; text: string }
> = {
  en: {
    area: "Math",
    options: ["3", "5", "7", "29/3"],
    picked: 1,
    text: story.en.exam.mistakes[0][0],
  },
  pt: {
    area: "Matemática",
    options: ["R$ 85,00", "R$ 100,00", "R$ 105,00", "R$ 120,00", "R$ 60,00"],
    picked: null,
    text: story.pt.exam.mistakes[0][0],
  },
};

/** en: a two-part SAT practice test; pt: Enem's second day, one 5-hour block. */
function sections(lang: Lang, running: boolean): Mock["sections"] {
  const { mock } = story[lang].exam;
  const total = mock.right + mock.wrong + mock.blank;

  if (lang === "pt") {
    return [
      {
        breakAfterMinutes: null,
        colorKey: null,
        essays: 0,
        index: 0,
        minutes: 300,
        name: null,
        navigation: null,
        questions: total,
        status: running ? "current" : "done",
        tools: null,
      },
    ];
  }

  const half = total / 2;
  return [
    {
      breakAfterMinutes: 10,
      colorKey: areaColor(lang, mock.areas[0][0]),
      essays: 0,
      index: 0,
      minutes: 32,
      name: mock.areas[0][0],
      navigation: null,
      questions: half,
      status: "done",
      tools: null,
    },
    {
      breakAfterMinutes: null,
      colorKey: areaColor(lang, mock.areas[1][0]),
      essays: 0,
      index: 1,
      minutes: 35,
      name: mock.areas[1][0],
      navigation: null,
      questions: half,
      status: running ? "current" : "done",
      tools: null,
    },
  ];
}

function runningSection(lang: Lang, parts: Mock["sections"]): NonNullable<Mock["current"]> {
  const { mock } = story[lang].exam;
  const section = parts.find((part) => part.status === "current")!;
  const count = section.questions;
  const at = lang === "pt" ? 46 : 6;
  const question = QUESTION[lang];
  const otherArea = lang === "pt" ? mock.areas[0][0] : question.area;
  type Question = NonNullable<Mock["current"]>["questions"][number];

  const items = Array.from({ length: count }, (_, index): Omit<Question, "number"> => {
    const own = index === at;
    return {
      area: lang === "pt" ? (index < count / 2 ? otherArea : question.area) : question.area,
      context: null,
      entry: null,
      format: "multipleChoice",
      image: null,
      itemId: `item-${index}`,
      options: own ? question.options : question.options.map((_, i) => String(i)),
      question: own ? question.text : `${index}`,
      select: null,
      set: null,
      skillId: "skill",
      unit: null,
      visual: null,
    };
  });

  const questions = numberMockQuestions(items).map(({ number, question }) => ({
    ...question,
    number,
  }));
  const drafts = questions
    .slice(0, at)
    .map((item, index) => ({
      answer: { selectedIndex: index % 4 },
      durationMs: 70_000,
      flagged: index === 2,
      itemId: item.itemId,
    }));

  if (question.picked !== null) {
    drafts.push({
      answer: { selectedIndex: question.picked },
      durationMs: 40_000,
      flagged: false,
      itemId: questions[at]?.itemId ?? "",
    });
  }

  const minutesLeft = lang === "pt" ? 151 : 26;
  const deadline = Date.now() + minutesLeft * 60_000 + 42_000;

  return {
    changedItemIds: [],
    changesLeft: null,
    deadline: new Date(deadline).toISOString(),
    drafts,
    kind: null,
    pace: getSectionPace({
      essays: section.essays,
      minutes: section.minutes,
      questions: count,
      startedAt: new Date(deadline - section.minutes * 60_000),
    }),
    plays: [],
    questionTotal: questions.length,
    questions,
    resume: at,
    section: section.index,
  };
}

function result(lang: Lang, parts: Mock["sections"], minutes: number): NonNullable<Mock["result"]> {
  const { mock } = story[lang].exam;
  const total = mock.right + mock.wrong + mock.blank;
  const half = Math.round(total / 2);
  const rights = lang === "pt" ? [24, 28] : [15, 16];
  const low = mock.low;
  const high = mock.high;
  const areaScale = lang === "pt" ? { max: 1000, min: 0 } : { max: 800, min: 200 };

  return {
    areas: mock.areas.map(([name, areaLow, areaHigh], index) => ({
      colorKey: areaColor(lang, name),
      correct: rights[index] ?? 0,
      name,
      score: {
        high: areaHigh,
        low: areaLow,
        scale: areaScale,
        score: Math.round((areaLow + areaHigh) / 2),
      },
      secondsPerQuestion: lang === "pt" ? 175 : 92,
      targetSecondsPerQuestion: getQuestionSeconds(parts[lang === "pt" ? 0 : index]!)
        .questionSeconds,
      total: half,
    })),
    blank: mock.blank,
    calibration: null,
    coherence: null,
    correct: mock.right,
    irt: {
      high,
      low,
      scale: lang === "pt" ? { max: 1000, min: 0 } : { max: 1600, min: 400 },
      score: Math.round((low + high) / 2),
      se: 25,
      theta: 0.4,
    },
    minutesUsed: lang === "pt" ? 271 : 61,
    net: null,
    plannedMinutes: minutes,
    points: null,
    preparation: {
      after: story[lang].exam.preparation + 0.04,
      before: story[lang].exam.preparation,
    },
    previous: null,
    scoring: "irt",
    topics: [],
    total,
    unansweredAtTimeout: 0,
  };
}

function mockView(lang: Lang, state: "running" | "finished"): Mock {
  const exam = story[lang].exam;
  const running = state === "running";
  const parts = sections(lang, running);
  const minutes = parts.reduce((sum, part) => sum + part.minutes, 0);
  const total = exam.mock.right + exam.mock.wrong + exam.mock.blank;

  return {
    adapt: null,
    blockId: "mock",
    brainPower: BRAIN_POWER_BONUS.weeklyChallenge,
    breakUntil: null,
    ceremony: null,
    certificates: [],
    checklist: [],
    current: running ? runningSection(lang, parts) : null,
    date: "2026-11-03",
    day: lang === "pt" ? 2 : null,
    leftOut: [],
    essays: [],
    examDocument: "notice",
    examName: exam.name,
    examQuestions: total,
    fullLength: lang === "pt",
    goalId: "exam",
    minutes,
    missionMoment: null,
    mockId: "mock",
    mistakes: [
      { cause: "gap", count: 4 },
      { cause: "misread", count: 3 },
      { cause: "trap", count: 2 },
    ],
    number: 1,
    passMarks: null,
    planItemId: "mock-item",
    practiceAvailable: !running,
    purpose: "planned",
    questions: total,
    reached: { energy: null, level: null },
    result: running ? null : result(lang, parts, minutes),
    reusedQuestions: 0,
    review: [],
    scoring: "irt",
    scoringNote: null,
    sections: parts,
    sessionId: null,
    shape:
      lang === "pt"
        ? { area: null, day: 2, kind: "full" }
        : { area: null, day: null, kind: "half" },
    scoreNotes: { counts: "rightAnswers", noticeScoring: null, relative: false, scale: null },
    speaking: null,
    settling: false,
    sizeSource: {
      formats: "notice",
      material: false,
      pastEdition: null,
      questions: "notice",
      subjects: "notice",
      time: "notice",
    },
    startTime: null,
    status: running ? "running" : "finished",
    timeZone: "America/Sao_Paulo",
    trueFalseLabels: "trueFalse",
    verdict: null,
    week: null,
  };
}

const ACTIONS = actions<Props["actions"]>({ refresh: NOOP });

const HREFS = {
  again: "/challenge/mock-item",
  continue: "/today",
  exit: "/today",
  mistakes: (mockId: string) => `/mistakes/practice?mockId=${mockId}`,
  speakingTask: () => "/conversation/x",
};

export function Mock({ lang, state }: { lang: Lang; state: "running" | "finished" }) {
  return (
    <Learn>
      <MockScreen actions={ACTIONS} buddy={null} hrefs={HREFS} mock={mockView(lang, state)} />
    </Learn>
  );
}
