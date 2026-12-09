import { type ExamText } from "../exam-text";
import { toWrittenPartText } from "../written-part-word";
import { EGE, EGE_WORDS } from "./ege-exam";

const citation = { passage: "", sourceId: "notice" };

export const PAPER = "Экзаменационная работа";
export const WRITTEN_PART = toWrittenPartText(PAPER);
export const WRITTEN_TASK = "Задача с развёрнутым ответом";
export const WRITTEN_PASSAGE = "Часть 2 содержит 6 заданий с развёрнутым ответом.";
export const OWN_NAME = "Part 2: Extended-Response Problems";

/** A paper whose questions and written tasks share its time, so the documents name both as it. */
export const SHARED_PAPER: ExamText = {
  ...EGE,
  structure: {
    ...EGE.structure,
    formats: [
      ...EGE.structure.formats,
      {
        citation: { passage: WRITTEN_PASSAGE, sourceId: "notice" },
        description: "",
        kind: "essay",
        options: null,
      },
    ],
    mock: {
      adaptive: false,
      citations: [],
      order: null,
      scoring: {
        description: "",
        method: "raw",
        parts: [
          {
            citation,
            maxPoints: 22,
            minimum: { unit: "points", value: 8 },
            name: PAPER,
            qualifying: false,
            questions: null,
          },
        ],
      },
      sections: [
        { day: null, kind: "objective", minutes: 235, name: PAPER, questions: 20 },
        {
          day: null,
          kind: "written",
          minutes: 235,
          name: PAPER,
          questions: null,
          tasks: [{ count: 6, description: WRITTEN_TASK, key: "long", points: 3 }],
        },
      ],
      timeLimitMinutes: 235,
      totalQuestions: 20,
    },
  },
};

/** What an exam was worded with before its written part had a name of its own. */
export const PAPER_WORDS = {
  ...EGE_WORDS,
  [PAPER]: "Exam Paper",
  [WRITTEN_TASK]: "Extended-response problem",
};
