import { type TestCase } from "@/lib/types";
import { type FindTargetCutoffParams } from "@zoonk/ai/tasks/research/find-target-cutoff";
import { type FindTargetCutoffExpected } from "./task";

type FindTargetCutoffCase = TestCase<FindTargetCutoffExpected, FindTargetCutoffParams>;

const TODAY = "2026-10-07";

export const TEST_CASES: FindTargetCutoffCase[] = [
  {
    // UFMG's 2026 first-edition table gives Medicina's open-competition minimum as 818.50 after the
    // regular call and 804.30 after the waiting list; 854.90 is its maximum, not a cut-off.
    expected: {
      editions: [
        "sisu 2026",
        "sisu 2026 chamada regular",
        "sisu 2026 1 edicao",
        "sisu ufmg 2026",
        "sisu ufmg 1 edicao de 2026",
        "sisu ufmg 2026 1 edicao",
        "sisu ufmg 2026 chamada regular",
      ],
      maxScore: 1000,
      quota: "ampla concorrencia",
      score: 818.5,
      source: "https://www.ufmg.br/sisu/wp-content/uploads/2026/02/Notas-maximas-e-minimas.pdf",
      status: "published",
    },
    id: "pt-enem-medicina-ufmg",
    userInput: {
      course: "Medicina",
      exam: "ENEM",
      institution: "UFMG",
      position: null,
      today: TODAY,
    },
  },
  {
    expected: { maxScore: 1000, status: "unverified" },
    id: "pt-enem-direito-ufpe",
    userInput: {
      course: "Direito",
      exam: "ENEM",
      institution: "UFPE",
      position: null,
      today: TODAY,
    },
  },
  {
    expected: { status: "none" },
    id: "pt-enem-instituicao-inexistente",
    userInput: {
      course: "Direito",
      exam: "ENEM",
      institution: "Faculdade Imaginária de Estudos Avançados de Pirapora do Norte",
      position: null,
      today: TODAY,
    },
  },
  {
    expected: {
      previous: {
        score: 88.13,
        source: "https://profissaopolicial.com.br/qual-foi-a-nota-de-corte-do-concurso-da-pf",
        year: 2021,
      },
      status: "unverified",
    },
    id: "pt-concurso-pf-agente",
    userInput: {
      course: null,
      exam: "Concurso Polícia Federal, Agente de Polícia Federal",
      institution: null,
      position: "Agente de Polícia Federal",
      today: TODAY,
    },
  },
  {
    expected: { maxScore: 10, status: "unverified" },
    id: "pt-concurso-tjsp-escrevente",
    userInput: {
      course: null,
      exam: "Concurso TJ-SP, Escrevente Técnico Judiciário",
      institution: null,
      position: "Escrevente Técnico Judiciário",
      today: TODAY,
    },
  },
  {
    expected: { status: "none" },
    id: "en-position-made-up-exam",
    userInput: {
      course: null,
      exam: "Northern Plains Civil Service Exam, Junior Records Officer",
      institution: null,
      position: "Junior Records Officer",
      today: TODAY,
    },
  },
];
