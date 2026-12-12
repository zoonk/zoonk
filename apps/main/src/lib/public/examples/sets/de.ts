import { type ExampleSet } from "../example-set";

export const de: ExampleSet = {
  career: {
    goal: "Data Analyst werden",
    name: "Data Analyst",
    skipped: "SQL-Grundlagen",
    topics: [
      { lessons: 6, title: "JOINs in SQL" },
      { lessons: 8, title: "Aggregationen und GROUP BY" },
      { lessons: 20, title: "Python für die Datenanalyse" },
      { lessons: 10, title: "Dashboards in Power BI" },
      { lessons: 6, title: "Portfolio und Fachinterviews" },
    ],
  },
  exam: {
    goal: "fürs Abitur lernen",
    headline: "Das Abitur schaffen",
    lessons: {
      next: "Integrale",
      title: "Ableitungen",
      titles: ["Was die Ableitung misst", "Die Potenzregel", "Die Kettenregel"],
    },
    mock: {
      firm: ["Vektoren", "Wahrscheinlichkeit"],
      mistakes: 3,
      name: "Mathematik",
      review: ["Ableitungen", "Integrale"],
      scores: [{ label: "Mathematik", range: "10–12 Punkte" }],
    },
    topics: [
      "Ableitungen",
      "Gedichtanalyse",
      "Integrale",
      "Vektoren",
      "Kalter Krieg",
      "Erörterung",
      "Binomialverteilung",
      "Ebenen im Raum",
      "Exponentialfunktionen",
      "Weimarer Republik",
      "Kurvendiskussion",
      "Epochen der Literatur",
      "Hypothesentest",
      "Wahrscheinlichkeit",
    ],
  },
  exams: "Abitur, IHK-Prüfung, Staatsexamen, Einbürgerungstest oder eine Klassenarbeit",
  goals: {
    anything: "Quantenphysik verstehen",
    business: "meine ersten 10 Kunden gewinnen",
    language: "in London Englisch sprechen können",
    school: "die Klausur in linearer Algebra bestehen",
  },
  move: "london",
  topic: {
    chapters: [
      "Warum die klassische Physik nicht mehr reichte",
      "Ist Licht Welle oder Teilchen?",
      "Das bohrsche Atommodell",
      "Die Unschärferelation",
      "Verschränkung",
    ],
    laterChapters: 7,
    name: "Quantenphysik von Grund auf",
    subjects: "Quantenphysik, Kunstgeschichte, wie die Börse funktioniert",
  },
};
