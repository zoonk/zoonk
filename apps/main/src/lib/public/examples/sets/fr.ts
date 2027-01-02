import { type ExampleSet } from "../example-set.ts";

export const fr: ExampleSet = {
  career: {
    goal: "devenir data analyst",
    topics: ["Les jointures en SQL", "Python pour l'analyse de données"],
  },
  currency: "eur",
  exam: {
    goal: "me préparer au bac",
    label: "Bac",
    lessons: {
      next: "Suites",
      title: "Dérivation",
      titles: ["Le nombre dérivé", "Dériver un produit", "Signe de la dérivée et variations"],
    },
    more: ["réussir le concours d'attaché territorial", "réussir le TOEIC"],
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
    name: "La physique quantique en partant de zéro",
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
