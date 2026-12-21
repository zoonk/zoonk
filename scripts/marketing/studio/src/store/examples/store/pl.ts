import { type StoreSample } from "../../store-examples";

export const pl: StoreSample = {
  algebra: {
    goal: "nauczyć się algebry",
    lessons: ["Co to jest zmienna?", "Wyznacz x", "Sprawdź rozwiązanie"],
    title: "Podstawy algebry",
  },
  chart: {
    day: "Dzień",
    days: ["Pt.", "Sob.", "Niedz."],
    question: "O ile procent wzrosła sprzedaż biletów z soboty na niedzielę?",
    reason: "100 dodatkowych biletów ÷ 400 z soboty = 25%.",
    subject: "Zmiana procentowa",
    topic: "Sprzedaż w weekend",
    value: "Sprzedane bilety",
  },
  earth: {
    goal: "poznać wnętrze Ziemi",
    labels: ["Skorupa", "Płaszcz", "Jądro", "Atmosfera"],
    prompt: "Nazwij warstwy Ziemi.",
    title: "Wnętrze Ziemi",
  },
  language: {
    goal: "mówić po angielsku",
    lessons: ["Zamów taksówkę", "Wskaż drogę", "Zapytaj o cenę"],
    title: "Angielski w podróży",
  },
  music: {
    explanation: "E obniża się do Es. C i G pozostają bez zmian.",
    prompt: "Zmień jedną nutę, by z C-dur powstał c-moll.",
    title: "Dur i moll",
  },
  sql: {
    explanation: "WHERE zachowuje tylko zamówienia powyżej 50 dolarów.",
    prompt: "Które zamówienia przekraczają 50 dolarów?",
  },
  turns: [
    {
      answer:
        "Każda kreska oznacza wspólną parę elektronów. **Dwie pary tworzą wiązanie podwójne.**",
      question: "Dlaczego są dwie kreski?",
    },
    { answer: "Cztery. **Po dwa z każdym atomem tlenu.**", question: "Ile wiązań tworzy węgiel?" },
  ],
};
