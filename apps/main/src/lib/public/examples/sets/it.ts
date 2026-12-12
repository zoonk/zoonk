import { type ExampleSet } from "../example-set";

export const it: ExampleSet = {
  career: {
    goal: "diventare data analyst",
    name: "Data analyst",
    skipped: "Basi di SQL",
    topics: [
      { lessons: 6, title: "JOIN in SQL" },
      { lessons: 8, title: "Aggregazioni e GROUP BY" },
      { lessons: 20, title: "Python per l'analisi dei dati" },
      { lessons: 10, title: "Dashboard con Power BI" },
      { lessons: 6, title: "Portfolio e colloqui tecnici" },
    ],
  },
  exam: {
    goal: "prepararmi alla maturità",
    headline: "Passare la maturità",
    label: "Maturità",
    lessons: {
      next: "Studio di funzione",
      title: "Derivate",
      titles: [
        "Che cosa misura una derivata",
        "Derivata di un prodotto",
        "Derivata di una funzione composta",
      ],
    },
    more: ["superare il test di medicina", "vincere un concorso pubblico"],
    topics: [
      "Derivate",
      "Limiti",
      "Analisi del testo",
      "Integrali",
      "Prima guerra mondiale",
      "Probabilità",
      "Studio di funzione",
      "Geometria analitica",
      "Il tema argomentativo",
      "Dante",
      "Leopardi",
      "Equazioni differenziali",
      "Statistica",
      "Il Novecento",
    ],
  },
  exams:
    "la maturità, il test di medicina, un concorso pubblico, l'esame della patente o una verifica a scuola",
  goals: {
    anything: "capire la fisica quantistica",
    business: "trovare i miei primi 10 clienti",
    language: "parlare inglese per vivere a Londra",
    school: "passare l'esame di algebra lineare",
  },
  move: "london",
  topic: {
    chapters: [
      "Perché la fisica classica non bastava",
      "La luce è un'onda o una particella?",
      "L'atomo di Bohr",
      "Il principio di indeterminazione",
      "L'entanglement",
    ],
    laterChapters: 7,
    name: "Fisica quantistica da zero",
    subjects: "La fisica quantistica, la storia dell'arte, come funziona la Borsa",
  },
  writing: {
    goal: "prepararmi alla prima prova della maturità",
    lessons: {
      next: "La conclusione",
      title: "Il testo argomentativo",
      titles: ["Formulare la tesi", "Sostenere un argomento", "Rispondere a un’obiezione"],
    },
  },
};
