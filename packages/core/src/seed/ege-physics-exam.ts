const citation = { passage: "", sourceId: "notice" };

const subject = (name: string, topics: string[], shortName?: string) => ({
  citation,
  group: null,
  name,
  questions: 5,
  ...(shortName ? { shortName } : {}),
  topics,
  weight: null,
});

/** The Russian physics paper an English learner prepares for, as its official documents word it. */
export const EGE_PHYSICS = {
  edition: {
    check: null,
    citations: [],
    dates: [],
    noticeUrl: null,
    questionCount: 26,
    sourceHash: null,
    timeZone: null,
    year: 2027,
  },
  language: "ru",
  name: "ЕГЭ",
  role: "Физика",
  structure: {
    formats: [],
    mock: null,
    rules: [],
    subjects: [
      subject("Механика", ["Кинематика", "Динамика"]),
      subject("Молекулярная физика. Термодинамика", ["Основы МКТ"], "МКТ и термодинамика"),
      subject("Электродинамика", ["Электрическое поле"]),
      subject("Квантовая физика", ["Фотоэффект"]),
    ],
  },
  topicFrequency: [],
};

/** The paper's timed parts, the second written in full: a plan's written part takes its name. */
export const EGE_PHYSICS_WRITTEN_MOCK = {
  adaptive: false,
  citations: [],
  order: null,
  scoring: {
    description: "",
    method: "raw",
    parts: [
      { citation, maxPoints: 23, minimum: null, name: "Часть 1", qualifying: false, questions: 20 },
      {
        citation,
        maxPoints: 22,
        minimum: null,
        name: "Часть 2",
        qualifying: false,
        questions: null,
      },
    ],
  },
  sections: [
    { day: null, kind: "objective", minutes: 120, name: "Часть 1", questions: 20 },
    {
      day: null,
      kind: "written",
      minutes: 115,
      name: "Часть 2",
      questions: null,
      tasks: [{ count: 6, description: "Задача с развёрнутым ответом", key: "long", points: 3 }],
    },
  ],
  timeLimitMinutes: 235,
  totalQuestions: 26,
};
