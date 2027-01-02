import { type ExampleSet } from "../example-set.ts";

const WRITING_GOAL = "practice argument essays for AP English Language";

export const en: ExampleSet = {
  career: { goal: "become a data analyst", topics: ["Joins in SQL", "Python for data analysis"] },
  currency: "usd",
  exam: {
    goal: "get ready for the SAT",
    label: "SAT",
    lessons: {
      next: "Quadratics",
      title: "Percentages",
      titles: ["Percent of a number", "Percent change", "Changes in a row multiply"],
    },
    mock: {
      sections: [
        { correct: 46, name: "Reading and Writing", questions: 54 },
        { correct: 24, name: "Math", questions: 44 },
      ],
      wrongPenalty: 0,
    },
    more: [WRITING_GOAL, "pass the bar exam"],
  },
  exams: "the SAT, the ACT, AP exams, the bar or a school test",
  goals: {
    anything: "understand quantum physics",
    business: "get my first 10 customers",
    language: "speak Spanish to live in Mexico City",
    school: "pass my linear algebra exam",
  },
  move: "mexico-city",
  topic: {
    chapters: [
      "Why classical physics wasn’t enough",
      "Is light a wave or a particle?",
      "The Bohr model of the atom",
      "The uncertainty principle",
      "Entanglement",
    ],
    name: "Quantum physics from scratch",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "Revising your draft",
      title: "The argument essay",
      titles: ["Taking a position", "Supporting a claim with evidence", "Answering objections"],
    },
  },
};
