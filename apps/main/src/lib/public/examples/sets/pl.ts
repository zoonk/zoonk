import { type ExampleSet } from "../example-set";

export const pl: ExampleSet = {
  career: {
    goal: "zostać analitykiem danych",
    name: "Analityk danych",
    skipped: "Podstawy SQL",
    topics: [
      { lessons: 6, title: "JOIN-y w SQL" },
      { lessons: 8, title: "Agregacje i GROUP BY" },
      { lessons: 20, title: "Python do analizy danych" },
      { lessons: 10, title: "Dashboardy w Power BI" },
      { lessons: 6, title: "Portfolio i rozmowy techniczne" },
    ],
  },
  exam: {
    goal: () => "przygotować się do matury w maju",
    headline: "Zdać maturę",
    lessons: {
      next: "Ciągi",
      title: "Funkcja kwadratowa",
      titles: ["Wierzchołek paraboli", "Miejsca zerowe", "Nierówności kwadratowe"],
    },
    mock: {
      firm: ["Planimetria", "Prawdopodobieństwo"],
      minutes: 180,
      mistakes: 3,
      name: "Matematyka",
      review: ["Funkcja kwadratowa", "Ciągi"],
      scores: [{ label: "Matematyka", range: "62–70%" }],
    },
    sittings: ["2027-05-04"],
    timeZone: "Europe/Warsaw",
    topics: [
      "Funkcja kwadratowa",
      "Ciągi",
      '"Lalka" Prusa',
      "Planimetria",
      "Genetyka",
      "Prawdopodobieństwo",
      "Trygonometria",
      "Stereometria",
      "Rozprawka",
      "Romantyzm",
      "Logarytmy",
      "Statystyka",
      "Pozytywizm",
      "Funkcja liniowa",
    ],
  },
  exams:
    "matura, egzamin ósmoklasisty, egzamin zawodowy, egzamin na aplikację albo sprawdzian w szkole",
  goals: {
    anything: "zrozumieć fizykę kwantową",
    business: "zdobyć pierwszych 10 klientów",
    language: "mówić po angielsku w Londynie",
    school: "zdać egzamin z algebry liniowej",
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
    laterChapters: 7,
    name: "Fizyka kwantowa od zera",
    subjects: "Fizyka kwantowa, historia sztuki, jak działa giełda",
  },
};
