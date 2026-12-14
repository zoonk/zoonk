import { type ExampleSet } from "../example-set.ts";

const WRITING_GOAL = "practice argument essays for AP English Language";

export const en: ExampleSet = {
  career: {
    goal: "become a data analyst",
    name: "Data analyst",
    skipped: "SQL basics",
    topics: [
      { lessons: 6, title: "Joins in SQL" },
      { lessons: 8, title: "Aggregations and GROUP BY" },
      { lessons: 20, title: "Python for data analysis" },
      { lessons: 10, title: "Dashboards in Tableau" },
      { lessons: 6, title: "Portfolio and technical interviews" },
    ],
  },
  exam: {
    goal: "get ready for the SAT",
    headline: "Prep for the SAT",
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
    topics: [
      "Linear equations",
      "Words in context",
      "Quadratics",
      "Percentages",
      "Transitions",
      "Command of evidence",
      "Circles",
      "Systems of equations",
      "Punctuation",
      "Ratios and rates",
      "Trigonometry",
      "Central ideas",
      "Exponents",
      "Probability",
      "Inferences",
      "Nonlinear functions",
      "Boundaries",
    ],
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
    laterChapters: 7,
    name: "Quantum physics from scratch",
    subjects: "Quantum physics, art history, how the stock market works",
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
