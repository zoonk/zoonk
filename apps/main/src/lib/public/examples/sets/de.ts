import { type ExampleSet } from "../example-set";

export const de: ExampleSet = {
  career: { goal: "Data Analyst werden", topics: ["JOINs in SQL", "Python für die Datenanalyse"] },
  currency: "eur",
  exam: {
    goal: "fürs Abitur lernen",
    label: "Abitur",
    lessons: {
      next: "Integrale",
      title: "Ableitungen",
      titles: ["Was die Ableitung misst", "Die Potenzregel", "Die Kettenregel"],
    },
    more: ["beim TOEFL gut abschneiden", "die IHK-Abschlussprüfung bestehen"],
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
    name: "Quantenphysik von Grund auf",
  },
  writing: {
    goal: "einen Aufsatz fürs Deutsch-Abitur schreiben",
    lessons: {
      next: "Der Schluss",
      title: "Die Erörterung",
      titles: ["Eine These formulieren", "Argumente belegen", "Ein Gegenargument entkräften"],
    },
  },
};
