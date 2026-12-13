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

const PAPER = "Экзаменационная работа";
const PAPER_MINUTES = 235;

/** Its questions and its written tasks share the paper's time, so the documents give both its name. */
export const EGE_PHYSICS_SHARED_PAPER = {
  formats: [
    {
      citation: {
        passage:
          "Часть 2 содержит 6 заданий с развёрнутым ответом, в которых необходимо представить решение задачи или ответ в виде объяснения с опорой на изученные явления или законы.",
        sourceId: "notice",
      },
      description: "",
      kind: "essay",
      options: null,
    },
  ],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: [
      { day: null, kind: "objective", minutes: PAPER_MINUTES, name: PAPER, questions: 20 },
      {
        day: null,
        kind: "written",
        minutes: PAPER_MINUTES,
        name: PAPER,
        questions: null,
        tasks: [{ count: 6, description: "Задача с развёрнутым ответом", key: "long", points: 3 }],
      },
    ],
    timeLimitMinutes: PAPER_MINUTES,
    totalQuestions: 20,
  },
};
