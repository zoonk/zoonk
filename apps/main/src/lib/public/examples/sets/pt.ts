import { type ExampleSet } from "../example-set";

const WRITING_GOAL = "fazer uma boa redação no Enem";

export const pt: ExampleSet = {
  career: {
    goal: "virar analista de dados",
    name: "Analista de dados",
    skipped: "SQL básico",
    topics: [
      { lessons: 6, title: "JOINs em SQL" },
      { lessons: 8, title: "Agregações e GROUP BY" },
      { lessons: 20, title: "Python para análise de dados" },
      { lessons: 10, title: "Painéis no Power BI" },
      { lessons: 6, title: "Portfólio e entrevistas técnicas" },
    ],
  },
  exam: {
    goal: "passar no concurso do INSS",
    headline: "Passar no concurso",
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
    topics: [
      "Concordância verbal",
      "Atos administrativos",
      "Direitos fundamentais",
      "Raciocínio lógico",
      "Direito Previdenciário",
      "Crase",
      "Informática",
      "Ética no serviço público",
      "Regência",
      "Lei 8.112",
      "Benefícios do RGPS",
      "Interpretação de texto",
      "Porcentagem",
      "Seguridade social",
    ],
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
    laterChapters: 7,
    name: "Física quântica do zero",
    subjects: "Física quântica, história da arte, como funciona a bolsa de valores",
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
