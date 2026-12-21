import { type StoreSample } from "../../store-examples";

export const fr: StoreSample = {
  algebra: {
    goal: "apprendre l’algèbre",
    lessons: ["Qu’est-ce qu’une variable ?", "Isoler x", "Vérifier la solution"],
    title: "Les bases de l’algèbre",
  },
  chart: {
    day: "Jour",
    days: ["Ven.", "Sam.", "Dim."],
    question: "Entre samedi et dimanche, quelle hausse en % ?",
    reason: "100 billets de plus ÷ 400 billets samedi = 25 %.",
    subject: "Variation en pourcentage",
    topic: "Ventes du week-end",
    value: "Billets vendus",
  },
  earth: {
    goal: "étudier la Terre",
    labels: ["Croûte", "Manteau", "Noyau", "Atmosphère"],
    prompt: "Nomme les couches de la Terre.",
    title: "L’intérieur de la Terre",
  },
  language: {
    goal: "parler anglais",
    lessons: ["Prendre un taxi", "Indiquer le chemin", "Demander le tarif"],
    title: "Se déplacer en anglais",
  },
  music: {
    explanation: "Le mi descend à mi bémol. Le do et le sol restent en place.",
    prompt: "Change une note pour passer de do majeur à do mineur.",
    title: "Majeur et mineur",
  },
  sql: {
    explanation: "WHERE garde les commandes de plus de 50 $.",
    prompt: "Quelles commandes coûtent plus de 50 $ ?",
  },
  turns: [
    {
      answer:
        "Chaque trait représente une paire d’électrons partagée. **Deux paires forment une liaison double.**",
      question: "Pourquoi deux traits ?",
    },
    {
      answer: "Quatre. **Deux avec chaque atome d’oxygène.**",
      question: "Combien de liaisons fait le carbone ?",
    },
  ],
};
