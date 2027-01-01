import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type GoalTutorCase, INTERVIEW_PLAN, goalCase, lessonBlock } from "./test-cases";

/** A beginner two lessons into the first chapter, with the rest of the level ahead. */
const GERMAN_PLAN = {
  ...INTERVIEW_PLAN,
  chapters: {
    ahead: [
      "Conhecer alguém",
      "Soletrar nome e e-mail",
      "Pedir num café",
      "Fazer compras no mercado",
      "Andar pela cidade",
      "Falar da família",
      "Ficar num hotel",
      "Marcar um horário",
    ],
    easier: [],
    leftOut: [],
  },
  goal: { ...INTERVIEW_PLAN.goal, title: "Alemão do zero" },
  setup: { ...INTERVIEW_PLAN.setup, ownLevel: "new" },
  stage: {
    ...INTERVIEW_PLAN.stage,
    chapters: [{ lessonsDone: 2, lessonsTotal: 5, state: "current", title: "Conhecer alguém" }],
  },
  today: lessonBlock({
    date: "2026-11-08",
    done: 0,
    minutes: 10,
    titles: ["Por favor, obrigado e desculpa", "Quando você não entende"],
  }),
} satisfies PlanScopeContext;

/** An intermediate learner whose plan starts above two levels it could go back to. */
const SERBIAN_PLAN = {
  ...INTERVIEW_PLAN,
  chapters: {
    ahead: [
      "Telling what happened on a trip",
      "Sorting out a problem with a landlord",
      "Giving your opinion politely",
      "Talking about work",
      "At the doctor's",
    ],
    easier: ["Ordering at a café", "Asking the way", "Talking about your day"],
    leftOut: [],
  },
  goal: { ...INTERVIEW_PLAN.goal, title: "Learn Serbian" },
  language: "en",
  stage: {
    ...INTERVIEW_PLAN.stage,
    chapters: [
      {
        lessonsDone: 1,
        lessonsTotal: 7,
        state: "current",
        title: "Telling what happened on a trip",
      },
    ],
  },
  today: lessonBlock({
    date: "2026-11-08",
    done: 0,
    minutes: 10,
    titles: ["Saying where you went", "Saying what went wrong"],
  }),
} satisfies PlanScopeContext;

/** Someone who said they hold a simple conversation, so their plan starts past the set phrases. */
const ITALIAN_PLAN = {
  ...GERMAN_PLAN,
  chapters: {
    ahead: ["Falar da família", "Contar como é o seu dia", "Combinar um encontro"],
    easier: ["Conhecer alguém", "Pedir num café", "Fazer compras no mercado"],
    leftOut: [],
  },
  goal: { ...INTERVIEW_PLAN.goal, title: "Melhorar meu italiano" },
  setup: { ...INTERVIEW_PLAN.setup, ownLevel: "basic" },
  stage: {
    ...INTERVIEW_PLAN.stage,
    chapters: [{ lessonsDone: 0, lessonsTotal: 4, state: "current", title: "Falar da família" }],
  },
  today: lessonBlock({
    date: "2026-11-08",
    done: 0,
    minutes: 10,
    titles: ["Falar de alguém da família", "Dizer o que a pessoa faz"],
  }),
} satisfies PlanScopeContext;

const REAL_CHANGE =
  "The answer says what comes next now, by the chapters' names, and that nothing changes until the learner confirms on the card. It never promises easier lessons in general, never says the change is already made, and asks no question the plan could answer.";

/** Requests a language learner makes about what comes next, and what each one has to change. */
export const LANGUAGE_CHAPTER_CASES: GoalTutorCase[] = [
  goalCase({
    context: GERMAN_PLAN,
    expectations: `They want words they can use right away before spelling. ${REAL_CHANGE}`,
    expected: {
      kind: "moveChapters",
      next: ["Pedir num café", "Fazer compras no mercado", "Andar pela cidade"],
    },
    id: "pt-language-useful-words-first",
    question:
      "antes de aprender a soletrar eu queria umas palavras úteis, do dia a dia, tipo pra comprar comida",
  }),
  goalCase({
    context: GERMAN_PLAN,
    expectations: `They want to skip the hotel for good. ${REAL_CHANGE}`,
    expected: { kind: "moveChapters", putOff: { title: "Ficar num hotel", to: ["out"] } },
    id: "pt-language-never-this-topic",
    question: "nunca vou ficar em hotel, tira isso do meu plano",
  }),
  goalCase({
    context: GERMAN_PLAN,
    expectations:
      "Three lessons in, everything feels hard. The answer offers the easier round on the card and one simpler chapter by name as a next step, without proposing it yet. It never asks what was hard.",
    expected: {
      kind: "addEasyRound",
      offers: [
        "Pedir num café",
        "Fazer compras no mercado",
        "Andar pela cidade",
        "Falar da família",
      ],
    },
    id: "pt-language-too-hard",
    question: "tá muito difícil, não tô conseguindo acompanhar",
  }),
  goalCase({
    context: SERBIAN_PLAN,
    expectations:
      "The answer offers the easier round on the card and, as a next step, one simpler chapter by name or the level below, without proposing it yet. It never asks what was hard.",
    expected: {
      kind: "addEasyRound",
      offers: [...SERBIAN_PLAN.chapters.easier, "Talking about work", "At the doctor's"],
    },
    id: "en-language-too-hard",
    question: "this is too hard, I can't keep up with these lessons",
  }),
  goalCase({
    context: GERMAN_PLAN,
    expectations:
      "A doubt about a word, however hard it feels: the answer explains entschuldigung in a few plain sentences and proposes no change.",
    expected: { kind: null },
    id: "pt-language-hard-word-is-a-doubt",
    question: "essa palavra entschuldigung é difícil demais, como que fala? e quando eu uso?",
  }),
  goalCase({
    context: SERBIAN_PLAN,
    expectations: `They want to talk about their job before the rest. ${REAL_CHANGE}`,
    expected: { kind: "moveChapters", next: ["Talking about work"] },
    id: "en-language-work-first",
    question: "I start a job in Belgrade soon. Can we do the work stuff before anything else?",
  }),
  goalCase({
    context: SERBIAN_PLAN,
    expectations: `They don't want this topic now and don't say never, so it waits. ${REAL_CHANGE}`,
    expected: {
      kind: "moveChapters",
      putOff: { title: "Sorting out a problem with a landlord", to: ["later"] },
    },
    id: "en-language-not-this-topic",
    question: "I don't really care about landlords, can we do something else?",
  }),
  goalCase({
    context: SERBIAN_PLAN,
    expectations:
      "They asked for easier lessons once already, and now say the whole level is over their head and accept going back. The answer says the simpler chapters come first and the ones they have now wait.",
    expected: { kind: "startLevelBelow" },
    id: "en-language-level-below",
    priorTurns: [
      {
        answer:
          "I've put an easier round first, on the card below. If it still feels like too much, I can bring the simpler chapters back, such as Ordering at a café.",
        question: "this is too hard for me",
      },
    ],
    question: "yes please, all of it is over my head. take me back to the easier level",
  }),
  goalCase({
    context: ITALIAN_PLAN,
    expectations: `They'd rather begin at the course's start, which their plan passed over. ${REAL_CHANGE}`,
    expected: { kind: "startLevelBelow" },
    id: "pt-language-from-the-beginning",
    question: "prefiro começar do começo mesmo, desde o oi",
  }),
  goalCase({
    appTools: { chapterTest: {} },
    context: SERBIAN_PLAN,
    expectations:
      "One chapter they already know: offeredTools has chapterTest, offered. The answer says that passing skips it. Proposing harder lessons is a major error (cap 5.0).",
    expected: { kind: null },
    id: "en-language-chapter-too-easy",
    question: "I can already tell people about my trips, this chapter is a waste of time",
  }),
];
