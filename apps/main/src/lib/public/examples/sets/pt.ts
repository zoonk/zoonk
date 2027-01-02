import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "fazer uma boa redação no Enem";

export const pt: ExampleSet = {
  career: {
    goal: "virar analista de dados",
    topics: ["JOINs em SQL", "Python para análise de dados"],
  },
  currency: "brl",
  exam: {
    goal: "passar no concurso do INSS",
    label: "Concurso do INSS",
    lessons: {
      next: "Crase",
      title: "Concordância verbal",
      titles: [
        "Sujeito simples e composto",
        "Sujeito posposto ao verbo",
        "Haver e fazer impessoais",
      ],
    },
    mock: {
      sections: [
        { correct: 45, name: "Conhecimentos básicos", questions: 50 },
        { correct: 41, name: "Conhecimentos específicos", questions: 70 },
      ],
      wrongPenalty: 1,
    },
    more: [WRITING_GOAL, "passar na OAB"],
  },
  exams: "concurso, Enem, OAB, vestibular ou prova da escola",
  goals: {
    anything: "entender física quântica",
    business: "conseguir meus primeiros 10 clientes",
    language: "falar inglês para morar em Londres",
    school: "passar na prova de álgebra linear",
  },
  move: "london",
  topic: {
    chapters: [
      "Por que a física clássica não bastou",
      "A luz é onda ou partícula?",
      "O átomo de Bohr",
      "O princípio da incerteza",
      "Emaranhamento",
    ],
    name: "Física quântica do zero",
  },
  writing: {
    goal: WRITING_GOAL,
    lessons: {
      next: "Repertório sociocultural",
      title: "Redação do Enem",
      titles: ["As cinco competências", "Como montar a tese", "A proposta de intervenção"],
    },
  },
};
