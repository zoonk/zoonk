import { type ExampleSet } from "../example-set.ts";

export const pl: ExampleSet = {
  career: {
    goal: "zostać analitykiem danych",
    topics: ["JOIN-y w SQL", "Python do analizy danych"],
  },
  currency: "pln",
  exam: {
    goal: "przygotować się do matury",
    label: "Matura",
    lessons: {
      next: "Ciągi",
      title: "Funkcja kwadratowa",
      titles: ["Wierzchołek paraboli", "Miejsca zerowe", "Nierówności kwadratowe"],
    },
    more: ["zdać egzamin ósmoklasisty", "zdać IELTS"],
  },
  exams:
    "matura, egzamin ósmoklasisty, egzamin zawodowy, egzamin na aplikację albo sprawdzian w szkole",
  goals: {
    anything: "zrozumieć fizykę kwantową",
    business: "zdobyć pierwszych 10 klientów",
    language: "mówić po angielsku w Londynie",
    school: "zdać egzamin z algebry liniowej",
  },
  move: "london",
  topic: {
    chapters: [
      "Dlaczego fizyka klasyczna przestała wystarczać",
      "Światło: fala czy cząstka?",
      "Model atomu Bohra",
      "Zasada nieoznaczoności",
      "Splątanie kwantowe",
    ],
    name: "Fizyka kwantowa od zera",
  },
  writing: {
    goal: "napisać rozprawkę na maturze",
    lessons: {
      next: "Zakończenie",
      title: "Rozprawka",
      titles: ["Jak postawić tezę", "Argumenty i przykłady", "Jak odpowiedzieć na kontrargument"],
    },
  },
};
