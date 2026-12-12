import { type ExampleSet } from "../example-set";

export const fr: ExampleSet = {
  career: {
    goal: "devenir data analyst",
    name: "Data analyst",
    skipped: "Les bases de SQL",
    topics: [
      { lessons: 6, title: "Les jointures en SQL" },
      { lessons: 8, title: "Agrégations et GROUP BY" },
      { lessons: 20, title: "Python pour l'analyse de données" },
      { lessons: 10, title: "Tableaux de bord Power BI" },
      { lessons: 6, title: "Portfolio et entretiens techniques" },
    ],
  },
  exam: {
    goal: "me préparer au bac",
    headline: "Réussir le bac",
    label: "Bac",
    lessons: {
      next: "Suites",
      title: "Dérivation",
      titles: ["Le nombre dérivé", "Dériver un produit", "Signe de la dérivée et variations"],
    },
    more: ["réussir le concours d'attaché territorial", "réussir le TOEIC"],
    topics: [
      "Dérivation",
      "Probabilités",
      "Suites",
      "La conscience",
      "Mécanique de Newton",
      "Fonction exponentielle",
      "Logarithme",
      "Géométrie dans l'espace",
      "Loi binomiale",
      "Le travail",
      "Intégration",
      "La dissertation",
      "Limites",
      "Le grand oral",
    ],
  },
  exams: "le bac, le brevet, un concours, le code de la route ou un contrôle en classe",
  goals: {
    anything: "comprendre la physique quantique",
    business: "trouver mes 10 premiers clients",
    language: "parler anglais pour vivre à Londres",
    school: "réussir mon partiel d'algèbre linéaire",
  },
  move: "london",
  topic: {
    chapters: [
      "Pourquoi la physique classique ne suffisait plus",
      "La lumière : onde ou particule ?",
      "L'atome de Bohr",
      "Le principe d'incertitude",
      "L'intrication quantique",
    ],
    laterChapters: 7,
    name: "La physique quantique en partant de zéro",
    subjects: "La physique quantique, l'histoire de l'art, le fonctionnement de la Bourse",
  },
  writing: {
    goal: "préparer la dissertation du bac de français",
    lessons: {
      next: "La conclusion",
      title: "La dissertation",
      titles: ["Analyser le sujet", "Construire un plan", "Appuyer un argument sur un exemple"],
    },
  },
};
