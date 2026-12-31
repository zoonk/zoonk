import { daysFrom } from "../../_utils/dates";
import { t } from "../../_utils/localize";
import { englishCourse } from "../../library/english/english-course";
import { type SeedLearner } from "../types";
import { marcosLanguageHistory } from "./marcos-language-history";

const MOVE_IN_DAYS = 160;

const marcos: SeedLearner = {
  attempts: [
    {
      answer: { selectedWords: ["many"] },
      day: -1,
      isCorrect: false,
      key: "how-many-deposit",
      mistake: {
        cause: "gap",
        snapshot: {
          answer: "How many is the deposit?",
          correctAnswer: "How much is the deposit?",
          explanation: "A caução é um preço, então é how much.",
          format: "fillBlank",
          misconception: "Usou how many para preço",
          question: "Complete a pergunta",
        },
        status: "fixed",
      },
      seconds: 18,
      skill: "ask-rent",
      step: { lesson: "how-much-is-the-rent", position: 9 },
    },
    {
      answer: { arrangedWords: ["utilities", "are", "included"] },
      day: -1,
      isCorrect: false,
      key: "utilities-included",
      mistake: {
        cause: "gap",
        snapshot: {
          answer: "Utilities are included?",
          correctAnswer: "Are utilities included?",
          format: "reading",
          question: "As contas estão incluídas?",
        },
        status: "open",
      },
      seconds: 22,
      skill: "ask-rent",
      step: { lesson: "how-much-is-the-rent", position: 10 },
    },
    {
      answer: { heardWords: ["the", "apartment", "is", "still", "available"] },
      day: -1,
      isCorrect: false,
      key: "still-available",
      mistake: {
        cause: "gap",
        snapshot: {
          answer: "The apartment is still available?",
          correctAnswer: "Is the apartment still available?",
          format: "spokenAnswer",
          question: "Fale em voz alta\n\nIs the apartment still available?",
        },
        status: "open",
      },
      seconds: 14,
      skill: "ask-rent",
      step: { lesson: "how-much-is-the-rent", position: 12 },
    },
    {
      answer: { selectedOptionId: "extra" },
      day: -1,
      isCorrect: true,
      key: "utilities-extra",
      seconds: 25,
      skill: "rental-words",
      step: { lesson: "how-much-is-the-rent", position: 13 },
    },
    {
      answer: { selectedIndex: 1 },
      day: -1,
      isCorrect: false,
      item: "first-last-rent",
      key: "first-last-rent",
      mistake: {
        cause: "misread",
        snapshot: {
          answer: "Só o aluguel do primeiro mês",
          context: "The landlord asked for first and last month's rent.",
          correctAnswer: "O primeiro e o último mês de aluguel, pagos adiantado",
          explanation:
            "“Last month's rent” é o aluguel do último mês, pago adiantado junto com o primeiro.",
          format: "multipleChoice",
          misconception: "Ignorou o “last month's rent”",
          question: "O que o proprietário pediu?",
        },
        status: "open",
      },
      seconds: 31,
      skill: "rental-words",
    },
  ],
  brainPower: 2180,
  email: "v2-language@zoonk.test",
  goal: {
    activityTime: "07:00",
    course: englishCourse,
    createdDay: -28,
    details: {
      answered: ["reason", "targetDate", "level", "buddy", "placement"],
      level: "A2",
      reason: t(
        "I’m moving to Toronto with my wife",
        "Vou me mudar pra Toronto com a minha esposa",
      ),
      skillLevels: { listening: "A2", reading: "B1", speaking: "A2", writing: "A2" },
      targetScore: "B1+",
    },
    key: "toronto",
    kind: "language",
    plan: {
      items: [
        { day: -26, kind: "lesson", lesson: "at-immigration", round: 0, status: "done" },
        { day: -20, kind: "lesson", lesson: "finding-your-way", round: 0, status: "done" },
        {
          day: -9,
          kind: "checkpoint",
          round: 0,
          status: "done",
          title: "Conversa: passando pela imigração",
        },
        { day: -1, kind: "lesson", lesson: "how-much-is-the-rent", round: 1, status: "done" },
        { day: 0, kind: "lesson", lesson: "there-is-there-are", round: 1, status: "todo" },
        { day: 2, kind: "lesson", lesson: "book-a-viewing", round: 1, status: "todo" },
        { day: 5, kind: "lesson", lesson: "reading-the-lease", round: 1, status: "todo" },
        { chapter: "bank-phone", kind: "chapter", round: 2, status: "todo" },
        { chapter: "first-week-at-work", kind: "chapter", round: 3, status: "todo" },
        { chapter: "doctor-pharmacy", kind: "chapter", round: 4, status: "todo" },
        { chapter: "social-life", kind: "chapter", round: 5, status: "todo" },
      ],
      skillLessons: {
        "apartment-rooms": 15,
        "ask-rent": 20,
        "book-viewing": 20,
        "describe-symptoms": 40,
        "follow-meeting": 50,
        "introduce-at-work": 40,
        "lease-terms": 20,
        "make-plans": 40,
        "open-account": 30,
        pharmacy: 30,
        "phone-plan": 25,
        "rental-words": 25,
        "small-talk": 50,
        "there-is-are": 20,
      },
    },
    prompt: t(
      "i need to speak english, moving to toronto in 6 months with my wife. i think i'm A2",
      "preciso falar inglês, vou me mudar pra Toronto em seis meses com a minha esposa. acho que tô no A2",
    ),
    title: "Inglês para Toronto",
  },
  history: { accuracy: 0.78, days: 28, energy: 81, minutesPerDay: 24, skipChance: 0.2 },
  key: "marcos",
  language: "pt",
  languageHistory: marcosLanguageHistory,
  memory: [
    {
      category: "goals",
      statement: t(
        "Moving to Toronto in March with his wife",
        "Vai se mudar para Toronto em março com a esposa",
      ),
    },
    { category: "background", statement: t("Works in IT", "Trabalha com TI") },
    {
      category: "routine",
      statement: t("Studies at 7 AM before work", "Estuda às 7h, antes do trabalho"),
    },
  ],
  milestones: [],
  name: "Marcos Oliveira",
  session: { finished: 0, started: true },
  skills: [
    { memory: "solid", skill: "explain-visit" },
    { memory: "mastered", skill: "airport-directions" },
    { memory: "learning", skill: "ask-rent" },
    { memory: "fading", skill: "rental-words" },
  ],
  timeZone: "America/Sao_Paulo",
  username: "marcos_toronto",
};

export function buildMarcos({ now }: { now: Date }): SeedLearner {
  return { ...marcos, goal: { ...marcos.goal, targetDate: daysFrom(now, MOVE_IN_DAYS) } };
}
