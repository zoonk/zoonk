import { type TestCase } from "@/lib/types";
import { type MemoryInsightParams } from "@zoonk/ai/tasks/memory/memory-insight";
import { type MemoryInsightOutput } from "@zoonk/ai/tasks/memory/memory-insight-rules";

export type MemoryInsightExpected = {
  kinds: MemoryInsightOutput["kind"][];
  mentions?: string[];
  /** Words the message must not use, such as a 24-hour time in US English. */
  avoids?: string[];
  languageWords?: string[];
};

type InsightCase = TestCase<MemoryInsightExpected, MemoryInsightParams>;

const FACTS: MemoryInsightParams["facts"] = [
  { category: "goals", statement: "Wants Law at a public university" },
  { category: "routine", statement: "Works until 7 pm on weekdays" },
];

const PT_FACTS: MemoryInsightParams["facts"] = [
  { category: "goals", statement: "Quer Direito na USP" },
  { category: "routine", statement: "Trabalha até as 19h nos dias de semana" },
];

const FADING_SESSIONS = [
  "Answers in the last 7 days: 96 on 5 days, 77% right.",
  "By part of the session, over 6 sessions: first third 92% right (32 answers), middle third 84% right (32 answers), last third 55% right (32 answers).",
  "Studied on 5 of the last 7 days, 31 minutes a day on average; the plan asks for 30.",
].join("\n");

const TIME_OF_DAY = [
  "Answers in the last 7 days: 100 on 6 days, 74% right.",
  "By time of day: 06:00-12:00 55% right (40 answers on 3 days); 21:00-24:00 87% right (60 answers on 4 days).",
  "Studied on 6 of the last 7 days, 28 minutes a day on average; the plan asks for 30.",
].join("\n");

const WEAK_SKILL = [
  "Answers in the last 7 days: 58 on 4 days, 79% right.",
  "Skills with the most trouble:",
  "- Percentages: 9 of 18 right, 8 mistakes (6 content gap, 2 fell for a trap)",
  "Recent mistakes on Percentages:",
  '- "What is 3/4 as a percentage?": answered "34%", right answer "75%"',
  '- "Write 2/5 as a percentage": answered "25%", right answer "40%"',
  '- "A price drops from $80 by 1/4. What percent off is that?": answered "14%", right answer "25%"',
  "Studied on 4 of the last 7 days, 26 minutes a day on average; the plan asks for 30.",
].join("\n");

const FLAT = [
  "Answers in the last 7 days: 84 on 5 days, 81% right.",
  "By part of the session, over 5 sessions: first third 82% right (28 answers), middle third 80% right (28 answers), last third 81% right (28 answers).",
  "Studied on 5 of the last 7 days, 30 minutes a day on average; the plan asks for 30.",
].join("\n");

function insightCase({
  expected,
  facts = FACTS,
  goal = "ENEM 2026",
  id,
  language = "en",
  recentInsights = [],
  signals,
}: Partial<MemoryInsightParams> & {
  expected: MemoryInsightExpected;
  id: string;
  signals: string;
}): InsightCase {
  return { expected, id, userInput: { facts, goal, language, recentInsights, signals } };
}

export const TEST_CASES: InsightCase[] = [
  insightCase({
    expected: { kinds: ["tip"], mentions: ["break", "pause", "last", "end"] },
    id: "en-tip-fading-sessions",
    signals: FADING_SESSIONS,
  }),
  insightCase({
    expected: {
      avoids: ["20:00", "21:00", "22:00", "23:00", "study time", "want to", "try studying at"],
      kinds: ["tip", "none"],
      mentions: ["pm", "evening", "night"],
    },
    id: "en-tip-time-of-day",
    signals: TIME_OF_DAY,
  }),
  insightCase({ expected: { kinds: ["none"] }, id: "en-none-flat", signals: FLAT }),
  insightCase({
    expected: { kinds: ["tip", "none"], mentions: ["fraction", "percent"] },
    id: "en-tip-weak-skill",
    signals: WEAK_SKILL,
  }),
  insightCase({
    expected: { kinds: ["none"] },
    id: "en-none-already-said",
    recentInsights: [
      "You miss the last questions of a session more often than the first ones. Try a two-minute break before them.",
    ],
    signals: FADING_SESSIONS,
  }),
  insightCase({
    expected: { kinds: ["none"] },
    id: "en-none-too-few-answers",
    signals: "Answers in the last 7 days: 8 on 2 days, 50% right.",
  }),
  insightCase({
    expected: {
      avoids: ["horario de estudo", "quer experimentar", "quer estudar", "experimentar estudar"],
      kinds: ["tip", "none"],
      languageWords: ["voce", "seu", "sua", "estud"],
      mentions: ["21", "22", "noite", "h"],
    },
    facts: PT_FACTS,
    id: "pt-tip-time-of-day",
    language: "pt",
    signals: TIME_OF_DAY,
  }),
  insightCase({
    expected: {
      kinds: ["tip"],
      languageWords: ["voce", "tente", "faca", "sua", "seu"],
      mentions: ["pausa", "intervalo", "final", "ultimas"],
    },
    facts: PT_FACTS,
    id: "pt-tip-fading-sessions",
    language: "pt",
    signals: FADING_SESSIONS,
  }),
];
