import { type ExampleSet } from "../example-set";

export const it: ExampleSet = {
  career: {
    goal: "diventare data analyst",
    topics: ["JOIN in SQL", "Python per l'analisi dei dati"],
  },
  currency: "eur",
  exam: {
    goal: "prepararmi alla maturità",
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
    name: "Fisica quantistica da zero",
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
