import { type StoreSample } from "../../store-examples";

export const de: StoreSample = {
  algebra: {
    goal: "Algebra lernen",
    lessons: ["Was ist eine Variable?", "Nach x auflösen", "Die Lösung prüfen"],
    title: "Grundlagen der Algebra",
  },
  chart: {
    day: "Tag",
    days: ["Fr", "Sa", "So"],
    question: "Um wie viel Prozent stieg der Kartenverkauf von Samstag auf Sonntag?",
    reason: "100 zusätzliche Karten ÷ 400 am Samstag = 25 %.",
    subject: "Prozentuale Änderung",
    topic: "Wochenendverkauf",
    value: "Verkaufte Karten",
  },
  earth: {
    goal: "die Erde erkunden",
    labels: ["Erdkruste", "Erdmantel", "Erdkern", "Atmosphäre"],
    prompt: "Benenne die Schichten der Erde.",
    title: "Aufbau der Erde",
  },
  language: {
    goal: "Englisch sprechen",
    lessons: ["Ein Taxi rufen", "Den Weg erklären", "Nach dem Preis fragen"],
    title: "Unterwegs auf Englisch",
  },
  music: {
    explanation: "Aus E wird Es. C und G bleiben gleich.",
    prompt: "Mach aus C-Dur mit nur einem Ton c-Moll.",
    title: "Dur und Moll",
  },
  sql: {
    explanation: "WHERE lässt nur Bestellungen über 50 $ übrig.",
    prompt: "Welche Bestellungen liegen über 50 $?",
  },
  turns: [
    {
      answer:
        "Jeder Strich steht für ein Elektronenpaar. **Zwei Paare bilden eine Doppelbindung.**",
      question: "Warum sind die Striche doppelt?",
    },
    {
      answer: "Vier. **Zwei mit jedem Sauerstoffatom.**",
      question: "Wie viele Bindungen hat der Kohlenstoff?",
    },
  ],
};
