import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { localDay } from "../../_utils/dates";
import { t } from "../../_utils/localize";
import { ENEM_AREAS } from "../../library/enem/enem-chapters";
import { enemCourse } from "../../library/enem/enem-course";
import { type EnemEdition } from "../../library/enem/enem-edition";
import { type SeedAttempt, type SeedGoal, type SeedLearner } from "../types";
import { anaGraph } from "./ana-graph";

const TIME_ZONE = "America/Sao_Paulo";
/** Untitled, as the planner's mocks are: apps name them by number. */
const FIRST_MOCK = "";

/** Never today, so on a Sunday it's the one a week ago. */
function lastSunday(now: Date): number {
  return -(localDay(now, TIME_ZONE).getUTCDay() || DAYS_PER_WEEK);
}

/** Unnamed, since apps name an exam's windows by kind. */
const EXAM_PHASES = [{ name: "" }, { name: "" }, { name: "" }, { name: "" }];

const anaAttempts: SeedAttempt[] = [
  {
    answer: { dontKnow: true },
    day: -14,
    isCorrect: false,
    item: "energy-loss-reason",
    key: "diagnostic-energy",
    placement: true,
    seconds: 40,
    skill: "energy-flow",
  },
  {
    answer: { selectedIndex: 1 },
    day: -14,
    isCorrect: true,
    item: "clt-era",
    key: "diagnostic-clt",
    placement: true,
    seconds: 35,
    skill: "vargas-era",
  },
  {
    answer: { selectedIndex: 0 },
    day: -14,
    isCorrect: true,
    item: "beach-sign",
    key: "diagnostic-sign",
    placement: true,
    seconds: 28,
    skill: "inference",
  },
  {
    answer: { selectedIndex: 3 },
    day: -14,
    isCorrect: false,
    item: "flashlight-current",
    key: "diagnostic-circuit",
    placement: true,
    seconds: 70,
    skill: "series-resistors",
  },
  {
    answer: { number: 18, values: { price: 120, rate: 15 } },
    day: -6,
    isCorrect: false,
    item: "discount-shirt",
    key: "shirt-discount",
    mistake: {
      cause: "misread",
      snapshot: {
        answer: "R$ 18",
        correctAnswer: "R$ 102",
        explanation: t(
          "That's what you save. You pay what's left after the discount.",
          "Isso é o que você economiza. Você paga o que sobra depois dele.",
        ),
        format: "numeric",
        misconception: t(
          "Gave the discount instead of the price paid",
          "Respondeu com o desconto em vez do preço pago",
        ),
        question: t(
          "An R$ 120 shirt is 15% off. How much do you pay, in reais?",
          "Uma camisa de R$ 120 está com 15% de desconto. Quanto você paga, em reais?",
        ),
      },
      status: "open",
    },
    seconds: 52,
    skill: "percent-discount",
  },
  {
    answer: { selectedIndex: 0 },
    day: -4,
    isCorrect: false,
    item: "fund-gain-loss",
    key: "fund-trap",
    mistake: {
      cause: "trap",
      snapshot: {
        answer: t("R$ 1,000", "R$ 1.000"),
        context: t(
          "An investor put R$ 1,000 into a fund. It gained 10% in the first month and lost 10% in the second.",
          "Um investidor aplicou R$ 1.000 num fundo. No primeiro mês, a aplicação rendeu 10%; no segundo, perdeu 10%.",
        ),
        correctAnswer: "R$ 990",
        explanation: t(
          "The 10% loss was on R$ 1,100, so the fund lost R$ 110.",
          "A perda de 10% saiu de R$ 1.100, então tirou R$ 110.",
        ),
        format: "multipleChoice",
        misconception: t(
          "Thought equal gains and losses cancel out",
          "Achou que ganho e perda iguais se anulam",
        ),
        question: t(
          "After the two months, the investor has:",
          "Ao fim dos dois meses, o investidor tem:",
        ),
      },
      status: "open",
    },
    seconds: 64,
    skill: "successive-percent",
  },
  {
    answer: { number: 5000, values: { energy: 50_000 } },
    day: -3,
    isCorrect: false,
    item: "energy-two-levels",
    key: "energy-one-level",
    mistake: {
      cause: "gap",
      snapshot: {
        answer: t("5,000 kcal", "5.000 kcal"),
        correctAnswer: "500 kcal",
        explanation: t(
          "Secondary consumers are two levels above producers, so multiply by 0.1 twice.",
          "Os consumidores secundários estão dois níveis acima dos produtores, então multiplique por 0,1 duas vezes.",
        ),
        format: "numeric",
        misconception: t("Went up only one level", "Subiu só um nível"),
        question: t(
          "The producers of an ecosystem capture 50,000 kcal. On average, how much reaches the secondary consumers?",
          "Os produtores de um ecossistema captam 50000 kcal. Em média, quanto chega aos consumidores secundários?",
        ),
      },
      status: "fixed",
    },
    seconds: 58,
    skill: "ten-percent-rule",
  },
  {
    answer: { number: 500, values: { energy: 50_000 } },
    day: -1,
    isCorrect: true,
    item: "energy-two-levels",
    key: "energy-two-levels-again",
    seconds: 40,
    skill: "ten-percent-rule",
  },
  {
    answer: { selectedIndex: 3 },
    day: -2,
    isCorrect: false,
    item: "flashlight-current",
    key: "circuit-one-resistor",
    mistake: {
      cause: "gap",
      snapshot: {
        answer: t("3.0 A", "3,0 A"),
        context: t(
          "A flashlight uses a 6 V battery connected to two resistors in series, one of 2 Ω and one of 4 Ω.",
          "Uma lanterna usa uma bateria de 6 V ligada a dois resistores em série, de 2 Ω e 4 Ω.",
        ),
        correctAnswer: t("1.0 A", "1,0 A"),
        explanation: t(
          "6 ÷ 2 uses only one resistor. In series they add up.",
          "6 ÷ 2 usa só um resistor. Em série eles se somam.",
        ),
        format: "multipleChoice",
        misconception: t("Used only the 2 Ω resistor", "Usou só o resistor de 2 Ω"),
        question: t(
          "What is the electric current in the circuit?",
          "Qual é a corrente elétrica no circuito?",
        ),
      },
      status: "open",
    },
    seconds: 95,
    skill: "series-resistors",
  },
  {
    answer: { selectedIndex: 0 },
    day: -7,
    isCorrect: true,
    item: "rule-of-three-cookies",
    key: "rule-of-three-cookies",
    seconds: 34,
    skill: "rule-of-three",
  },
  {
    answer: { selectedIndex: 1 },
    day: -5,
    isCorrect: false,
    item: "rule-of-three-printer",
    key: "rule-of-three-printer",
    mistake: {
      cause: "trap",
      snapshot: {
        answer: t("1.6 minutes", "1,6 minuto"),
        context: t(
          "An office printer prints 60 pages in 4 minutes.",
          "A impressora de um escritório imprime 60 páginas em 4 minutos.",
        ),
        correctAnswer: t("10 minutes", "10 minutos"),
        explanation: t(
          "More pages can't take less time: the proportion was set up upside down.",
          "Mais páginas não podem levar menos tempo: a proporção foi montada invertida.",
        ),
        format: "multipleChoice",
        misconception: t("Set up the proportion upside down", "Montou a proporção invertida"),
        question: t(
          "How long does it take to print 150 pages?",
          "Quanto tempo leva para imprimir 150 páginas?",
        ),
      },
      status: "open",
    },
    seconds: 41,
    skill: "rule-of-three",
  },
  {
    answer: { selectedIndex: 1 },
    day: -2,
    isCorrect: false,
    item: "rule-of-three-juice",
    key: "rule-of-three-juice",
    mistake: {
      cause: "trap",
      snapshot: {
        answer: t("2.4 oranges", "2,4 laranjas"),
        context: t(
          "A juice stand squeezes 6 oranges for every 2 glasses of juice.",
          "Uma barraca de suco espreme 6 laranjas a cada 2 copos de suco.",
        ),
        correctAnswer: t("15 oranges", "15 laranjas"),
        explanation: t(
          "More glasses can't take fewer oranges: the proportion was set up upside down.",
          "Mais copos não podem levar menos laranjas: a proporção foi montada invertida.",
        ),
        format: "multipleChoice",
        misconception: t("Set up the proportion upside down", "Montou a proporção invertida"),
        question: t("How many oranges make 5 glasses?", "Quantas laranjas rendem 5 copos?"),
      },
      status: "open",
    },
    seconds: 37,
    skill: "rule-of-three",
  },
  ...(
    [
      [-13, "percent-basics"],
      [-12, "main-idea"],
      [-11, "energy-flow"],
      [-8, "rule-of-three"],
    ] as const
  ).map(([day, skill]): SeedAttempt => ({
    answer: { selectedIndex: 0 },
    day,
    isCorrect: true,
    key: `lesson-${skill}`,
    seconds: 25,
    skill,
  })),
];

const anaProfile: Omit<SeedLearner, "goal"> = {
  attempts: anaAttempts,
  brainPower: 4340,
  email: "v2-exam@zoonk.test",
  history: { accuracy: 0.72, days: 14, energy: 72, minutesPerDay: 45, skipChance: 0.1 },
  key: "ana",
  language: "pt",
  memory: [
    {
      category: "goals",
      origin: "said",
      statement: t("Wants to study medicine at UFMG", "Quer cursar Medicina na UFMG"),
    },
    {
      category: "routine",
      origin: "said",
      statement: t("Studies at night after school", "Estuda à noite, depois da escola"),
    },
    {
      category: "routine",
      origin: "said",
      statement: t("Takes a prep class on Saturday mornings", "Faz cursinho aos sábados de manhã"),
    },
    {
      category: "learning",
      origin: "noticed",
      statement: t(
        "Does better in humanities than in natural sciences",
        "Vai melhor em Ciências Humanas do que em Ciências da Natureza",
      ),
    },
  ],
  milestones: [{ day: -3, key: "yellow", kind: "belt", shown: true }],
  name: "Ana Souza",
  plus: true,
  session: { finished: 1, started: true },
  skills: [
    { memory: "solid", skill: "percent-basics" },
    { memory: "solid", skill: "rule-of-three" },
    { memory: "mastered", skill: "main-idea" },
    { memory: "solid", skill: "inference" },
    { memory: "solid", skill: "coffee-with-milk" },
    { memory: "learning", skill: "vargas-era" },
    { memory: "fading", skill: "energy-flow" },
    { memory: "learning", skill: "ten-percent-rule" },
    { memory: "learning", skill: "series-resistors" },
    { memory: "learning", skill: "successive-percent" },
  ],
  timeZone: TIME_ZONE,
  username: "ana_enem",
};

function anaGoal({ edition, now }: { edition: EnemEdition; now: Date }): SeedGoal {
  const firstMock = lastSunday(now);

  return {
    course: enemCourse,
    createdDay: -14,
    dailyMinutes: 45,
    details: {
      answered: ["target", "targetDate", "level", "buddy", "placement", "schedule"],
      examName: "ENEM",
      examTarget: "admission",
      examYear: edition.year,
      institution: "UFMG",
      level: "intermediate",
      targetCourse: t("Medicine", "Medicina"),
      targetScore: "720",
    },
    exam: "enem",
    key: "enem",
    kind: "exam",
    plan: {
      changes: [
        {
          day: firstMock + 1,
          kind: "edited",
          payload: {
            operations: [{ areas: [ENEM_AREAS.sciences], kind: "focusAreas" }],
            source: "system",
          },
          reason: t(
            "On Monday, we moved 20 minutes from Humanities to Natural Sciences. You're doing well in Humanities.",
            "Na segunda, passamos 20 min de Ciências Humanas para Ciências da Natureza. Você está indo bem em Humanas.",
          ),
        },
        {
          day: -1,
          kind: "edited",
          payload: {
            effect: { endDateAfter: null, endDateBefore: null, lessonsAdded: 0, lessonsRemoved: 0 },
            operations: [{ kind: "setWeekdayMinutes", minutes: 0, weekdays: [6] }],
            source: "memory",
          },
          reason: t(
            "You take a prep course on Saturday mornings.",
            "Você faz cursinho aos sábados de manhã.",
          ),
          status: "proposed",
        },
      ],
      examChoices: [
        {
          group: t("Foreign language", "Língua Estrangeira"),
          subjects: [t("English", "Língua Inglesa")],
        },
      ],
      focusAreas: [ENEM_AREAS.sciences],
      graph: anaGraph,
      items: [
        { day: -13, kind: "lesson", lesson: "what-a-percent-is", phase: 0, status: "done" },
        { day: -12, kind: "lesson", lesson: "main-idea", phase: 0, status: "done" },
        { day: -10, kind: "lesson", lesson: "first-republic", phase: 0, status: "done" },
        { day: -8, kind: "lesson", lesson: "rule-of-three", phase: 0, status: "done" },
        { day: firstMock, kind: "mock", phase: 0, status: "done", title: FIRST_MOCK },
        { day: 0, kind: "lesson", lesson: "percent-discount", phase: 0, status: "todo" },
        { day: 1, kind: "lesson", lesson: "raise-then-discount", phase: 0, status: "todo" },
        { day: 2, kind: "lesson", lesson: "food-chain-energy", phase: 0, status: "todo" },
        { day: 3, kind: "lesson", lesson: "ohms-law", phase: 0, status: "todo" },
      ],
      phases: EXAM_PHASES,
    },
    prompt: t(
      `I want to get into med school at a federal university, so I’m taking the ENEM in ${edition.year}`,
      `quero passar em medicina na federal, vou fazer o enem de ${edition.year}`,
    ),
    studyTime: "19:00",
    targetDate: new Date(`${edition.examDays[0]}T00:00:00.000Z`),
    title: `ENEM ${edition.year}`,
  };
}

export function buildAna(context: { edition: EnemEdition; now: Date }): SeedLearner {
  const mock = { correct: 21, day: lastSunday(context.now), title: FIRST_MOCK, total: 30 };

  return {
    ...anaProfile,
    goal: anaGoal(context),
    history: { ...anaProfile.history, mocks: [mock] },
    milestones: [
      ...anaProfile.milestones,
      { day: mock.day, key: "aviator", kind: "glasses", shown: true },
    ],
  };
}
