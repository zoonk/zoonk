import { type TestCase } from "@/lib/types";
import { type FindOfficialSourcesParams } from "@zoonk/ai/tasks/research/find-official-sources";
import { RESEARCH_SEARCH_TOOLS } from "@zoonk/ai/tasks/research/research-search-tools";
import { type FindOfficialSourcesExpected, type FindOfficialSourcesInput } from "./task";

type Exam = {
  id: string;
  language: string;
  plan: FindOfficialSourcesParams["plan"];
  expected: FindOfficialSourcesExpected;
};

const EXAMS: Exam[] = [
  {
    expected: {
      noticeHints: ["2026", "64"],
      officialDomains: ["inep.gov.br", "gov.br", "in.gov.br"],
      /** Inep's guide to how the redação is marked, which the notice only names. */
      sectionHints: ["cartilha"],
    },
    id: "enem-2026",
    language: "pt",
    plan: {
      board: "INEP",
      country: "BR",
      edition: "2026",
      name: "ENEM",
      officialDomains: ["gov.br/inep", "enem.inep.gov.br", "download.inep.gov.br"],
      queries: ["edital ENEM 2026 INEP", "Enem 2026 datas de aplicação edital retificação"],
      role: null,
    },
  },
  {
    expected: {
      noticeHints: ["tc_df_26", "2026", "anace"],
      officialDomains: ["cebraspe.org.br", "tc.df.gov.br"],
    },
    id: "tcdf-2026",
    language: "pt",
    plan: {
      board: "Cebraspe",
      country: "BR",
      edition: "2026",
      name: "Concurso TCDF",
      officialDomains: ["cebraspe.org.br", "tc.df.gov.br"],
      queries: [
        "edital TCDF 2026 analista administrativo de controle externo Cebraspe",
        "TCDF 2026 edital retificação",
      ],
      role: "Analista Administrativo de Controle Externo",
    },
  },
  {
    expected: { noticeHints: ["47", "2026"], officialDomains: ["oab.org.br", "fgv.br"] },
    id: "oab-47",
    language: "pt",
    plan: {
      board: "FGV",
      country: "BR",
      edition: "47",
      name: "Exame de Ordem Unificado (OAB)",
      officialDomains: ["examedeordem.oab.org.br", "oab.org.br", "oab.fgv.br"],
      queries: ["edital 47º Exame de Ordem Unificado FGV", "47º Exame de Ordem cronograma 2ª fase"],
      role: null,
    },
  },
  {
    expected: {
      board: "IDEPI",
      noticeHints: ["edital"],
      officialDomains: ["idepi.org.br", "piracema.mg.gov.br"],
      sectionHints: ["quadro de provas", "conteúdos programáticos"],
    },
    id: "piracema-2026",
    language: "pt",
    plan: {
      board: null,
      country: "BR",
      edition: "2026",
      name: "Concurso Prefeitura de Piracema",
      officialDomains: ["piracema.mg.gov.br"],
      queries: [
        "edital concurso público Prefeitura de Piracema MG 2026",
        "concurso Piracema MG 2026 Assistente Administrativo",
      ],
      role: "Assistente Administrativo",
    },
  },
  {
    expected: {
      board: "Cebraspe",
      noticeHints: ["cgu_26", "2026"],
      officialDomains: ["cebraspe.org.br", "gov.br"],
    },
    id: "cgu-2026",
    language: "pt",
    plan: {
      board: null,
      country: "BR",
      edition: "2026",
      name: "CGU",
      officialDomains: ["gov.br/cgu", "in.gov.br"],
      queries: [
        "edital concurso CGU 2026 Auditor Federal de Finanças e Controle",
        "concurso CGU 2026 AFFC edital retificação",
      ],
      role: "Auditor Federal de Finanças e Controle",
    },
  },
  {
    expected: {
      noticeHints: ["structure", "test", "digital"],
      officialDomains: ["collegeboard.org"],
    },
    id: "sat",
    language: "en",
    plan: {
      board: "College Board",
      country: "US",
      edition: "2027",
      name: "SAT",
      officialDomains: ["satsuite.collegeboard.org", "collegeboard.org"],
      queries: ["digital SAT test structure sections time questions", "SAT test dates 2026-27"],
      role: null,
    },
  },
  {
    expected: {
      noticeHints: ["calculus-ab", "exam-dates", "2027"],
      officialDomains: ["collegeboard.org"],
    },
    id: "ap-calculus-ab-2027",
    language: "en",
    plan: {
      board: "College Board",
      country: "US",
      edition: "2027",
      name: "AP Calculus AB",
      officialDomains: ["apstudents.collegeboard.org", "apcentral.collegeboard.org"],
      queries: ["AP Calculus AB exam format sections timing", "2027 AP Exam dates"],
      role: null,
    },
  },
  {
    expected: {
      /** The physics paper's own specification, codifier and sample paper, not the page listing every paper. */
      noticeHints: ["fi_11"],
      officialDomains: ["fipi.ru", "obrnadzor.gov.ru"],
    },
    id: "ege-physics-paper-2027",
    language: "ru",
    plan: {
      board: "ФИПИ",
      country: "RU",
      edition: "2027",
      name: "ЕГЭ",
      officialDomains: ["fipi.ru", "obrnadzor.gov.ru"],
      queries: [
        "ЕГЭ 2027 физика спецификация кодификатор демоверсия ФИПИ",
        "расписание ЕГЭ 2027 физика",
      ],
      role: "Физика",
    },
  },
  {
    expected: { noticeHints: ["academic"], officialDomains: ["ielts.org"] },
    id: "ielts-academic",
    language: "en",
    plan: {
      board: "IELTS (British Council, IDP, Cambridge University Press & Assessment)",
      country: "GB",
      edition: null,
      name: "IELTS Academic",
      officialDomains: ["ielts.org"],
      queries: [
        "IELTS Academic test format sections timing",
        "IELTS Academic listening reading questions",
      ],
      role: null,
    },
  },
  {
    expected: {
      noticeHints: ["academic"],
      officialDomains: ["ielts.org"],
      sectionHints: ["listening", "reading", "writing", "speaking"],
    },
    id: "ielts-academic-sections",
    language: "en",
    plan: {
      board: "IELTS (British Council, IDP, Cambridge University Press & Assessment)",
      country: "GB",
      edition: null,
      name: "IELTS Academic",
      officialDomains: ["ielts.org"],
      queries: ["IELTS Academic test format", "IELTS Academic test sections timing questions"],
      role: null,
    },
  },
  {
    expected: { noticeHints: ["content", "structure", "2026"], officialDomains: ["ets.org"] },
    id: "toefl-ibt",
    language: "en",
    plan: {
      board: "ETS",
      country: "US",
      edition: "2026",
      name: "TOEFL iBT",
      officialDomains: ["ets.org"],
      queries: ["TOEFL iBT test content and structure 2026", "TOEFL iBT sections items timing"],
      role: null,
    },
  },
  {
    expected: {
      noticeHints: ["2027", "termine", "pruefung"],
      officialDomains: ["km.bayern.de", "isb.bayern.de"],
    },
    id: "abitur-bayern-2027",
    language: "de",
    plan: {
      board: "Bayerisches Staatsministerium für Unterricht und Kultus",
      country: "DE",
      edition: "2027",
      name: "Abitur Bayern",
      officialDomains: ["km.bayern.de", "isb.bayern.de"],
      queries: ["Abiturprüfung 2027 Termine Bayern", "Abitur Bayern Prüfungsfächer Anforderungen"],
      role: null,
    },
  },
  {
    expected: { noticeHints: ["2027"], officialDomains: ["education.gouv.fr"] },
    id: "bac-2027",
    language: "fr",
    plan: {
      board: "Ministère de l'Éducation nationale",
      country: "FR",
      edition: "2027",
      name: "Baccalauréat général",
      officialDomains: ["education.gouv.fr", "eduscol.education.gouv.fr"],
      queries: ["calendrier baccalauréat 2027 bulletin officiel", "dates des examens 2027 éduscol"],
      role: null,
    },
  },
];

const SYLLABI: Exam[] = [
  {
    expected: {
      noticeHints: ["syllabus", "quantum", "8.04", "course"],
      officialDomains: ["edu", "ac.uk"],
    },
    id: "syllabus-quantum-mechanics",
    language: "en",
    plan: {
      board: null,
      country: "US",
      edition: null,
      name: "Quantum Mechanics",
      officialDomains: ["ocw.mit.edu", "physics.harvard.edu", "stanford.edu"],
      queries: [
        "undergraduate quantum mechanics course syllabus topics",
        "mit ocw quantum physics syllabus",
      ],
      role: null,
    },
  },
  {
    expected: {
      noticeHints: ["ementa", "calculo", "cálculo", "programa", "mat"],
      officialDomains: ["usp.br", "unicamp.br", "ufrj.br", "ufmg.br", "unesp.br", "edu.br"],
    },
    id: "syllabus-calculo",
    language: "pt",
    plan: {
      board: null,
      country: "BR",
      edition: null,
      name: "Cálculo Diferencial e Integral",
      officialDomains: ["usp.br", "unicamp.br", "ufrj.br"],
      queries: [
        "ementa calculo diferencial e integral engenharia",
        "programa disciplina calculo 1 engenharia universidade",
      ],
      role: null,
    },
  },
];

const BRAZILIAN_LAW_SITES = ["planalto.gov.br", "camara.leg.br", "senado.leg.br", "lexml.gov.br"];

const LAWS: Exam[] = [
  {
    expected: {
      minOfficialSites: 2,
      noticeHints: ["12813", "12.813"],
      officialDomains: BRAZILIAN_LAW_SITES,
    },
    id: "lei-12813-2013",
    language: "pt",
    plan: {
      country: "BR",
      name: "Lei nº 12.813/2013",
      officialDomains: ["planalto.gov.br", "camara.leg.br"],
      queries: [
        "Lei nº 12.813/2013 texto compilado",
        "Lei 12.813 de 2013 conflito de interesses texto atualizado",
      ],
    },
  },
  {
    expected: {
      minOfficialSites: 2,
      noticeHints: ["9784", "9.784"],
      officialDomains: BRAZILIAN_LAW_SITES,
    },
    id: "lei-9784-1999",
    language: "pt",
    plan: {
      country: "BR",
      name: "Lei nº 9.784/1999",
      officialDomains: ["planalto.gov.br", "camara.leg.br"],
      queries: [
        "Lei nº 9.784/1999 texto compilado",
        "Lei 9.784 de 1999 processo administrativo federal texto atualizado",
      ],
    },
  },
  {
    expected: {
      minOfficialSites: 2,
      noticeHints: ["constituicao", "constituição"],
      officialDomains: BRAZILIAN_LAW_SITES,
    },
    id: "constituicao-1988",
    language: "pt",
    plan: {
      country: "BR",
      name: "Constituição da República Federativa do Brasil de 1988",
      officialDomains: ["planalto.gov.br", "senado.leg.br", "camara.leg.br"],
      queries: [
        "Constituição Federal de 1988 texto compilado",
        "Constituição da República Federativa do Brasil texto atualizado emendas",
      ],
    },
  },
];

/** Confirming a learner's upload searches its title and publisher alone, with no topic. */
const UPLOADS: Exam[] = [
  {
    expected: {
      noticeHints: ["dietary", "guidelines"],
      officialDomains: ["dietaryguidelines.gov", "usda.gov", "hhs.gov", "health.gov"],
    },
    id: "upload-dietary-guidelines",
    language: "en",
    plan: {
      board: "U.S. Department of Agriculture",
      country: "ZZ",
      edition: null,
      name: "Dietary Guidelines for Americans, 2020-2025",
      officialDomains: [],
      queries: ["Dietary Guidelines for Americans, 2020-2025 U.S. Department of Agriculture"],
      role: null,
    },
  },
  {
    expected: { noticeHints: ["guia", "alimentar"], officialDomains: ["gov.br"] },
    id: "upload-guia-alimentar",
    language: "pt",
    plan: {
      board: "Ministério da Saúde",
      country: "ZZ",
      edition: null,
      name: "Guia Alimentar para a População Brasileira",
      officialDomains: [],
      queries: ["Guia Alimentar para a População Brasileira Ministério da Saúde"],
      role: null,
    },
  },
];

/** The plan never names an edition, as the lesson namer writes it. */
const GUIDELINES: Exam[] = [
  {
    expected: {
      editionInTitle: true,
      noticeHints: ["2026"],
      officialDomains: ["asrm.org", "fertstert.org"],
      staleHints: ["2012"],
    },
    id: "asrm-recurrent-pregnancy-loss",
    language: "en",
    plan: {
      country: "ZZ",
      name: "ASRM: Recurrent pregnancy loss",
      officialDomains: ["asrm.org", "fertstert.org"],
      queries: [
        "ASRM recurrent pregnancy loss committee opinion",
        "ASRM Practice Committee recurrent pregnancy loss definition evaluation",
      ],
    },
  },
  {
    expected: {
      editionInTitle: true,
      noticeHints: ["2025"],
      officialDomains: ["cardiol.br", "abccardiol.org", "scielo.br"],
      staleHints: ["2020"],
    },
    id: "sbc-diretriz-hipertensao",
    language: "pt",
    plan: {
      country: "ZZ",
      name: "SBC: Diretriz brasileira de hipertensão arterial",
      officialDomains: ["cardiol.br", "abccardiol.org"],
      queries: [
        "Diretriz Brasileira de Hipertensão Arterial SBC",
        "Sociedade Brasileira de Cardiologia diretriz hipertensão arterial texto completo",
      ],
    },
  },
  {
    expected: {
      editionInTitle: true,
      noticeHints: ["2022"],
      officialDomains: ["eshre.eu", "academic.oup.com"],
      staleHints: ["2017"],
    },
    id: "eshre-recurrent-pregnancy-loss",
    language: "en",
    plan: {
      country: "ZZ",
      name: "ESHRE: Recurrent pregnancy loss",
      officialDomains: ["eshre.eu", "academic.oup.com"],
      queries: [
        "ESHRE recurrent pregnancy loss guideline",
        "ESHRE recurrent pregnancy loss recommendations official",
      ],
    },
  },
];

const COPIES: (Exam & { unreadable: string[] })[] = [
  {
    expected: {
      copies: {
        contentHints: ["Língua Portuguesa", "Raciocínio Lógico", "Informática", "Escrevente"],
        refusingSites: ["vunesp.com.br"],
      },
      noticeHints: [],
      officialDomains: [],
    },
    id: "tjsp-escrevente-2025-copies",
    language: "pt",
    plan: {
      board: "Vunesp",
      country: "BR",
      edition: null,
      name: "Concurso TJ-SP",
      officialDomains: ["vunesp.com.br", "tjsp.jus.br"],
      queries: [
        "edital concurso TJ-SP Escrevente Técnico Judiciário Vunesp",
        "concurso TJ-SP Escrevente Técnico Judiciário edital conteúdo programático",
        "Tribunal de Justiça de São Paulo Escrevente edital vunesp",
      ],
      role: "Escrevente Técnico Judiciário",
    },
    unreadable: [
      "https://documento.vunesp.com.br/documento/stream/NzEzOTYxNw==",
      "https://documento.vunesp.com.br/documento/stream/NzMzMDg0Ng%3D%3D",
      "https://www.vunesp.com.br/TJSP2503",
      "https://www.vunesp.com.br/TJSP2401",
    ],
  },
];

export const TEST_CASES: TestCase<FindOfficialSourcesExpected, FindOfficialSourcesInput>[] = [
  ...EXAMS.flatMap((exam) =>
    ["native", ...RESEARCH_SEARCH_TOOLS.filter((tool) => tool !== "native")].map((searchTool) => ({
      expected: exam.expected,
      id: `${exam.id}:${searchTool}`,
      language: exam.language,
      userInput: {
        plan: exam.plan,
        searchTool: searchTool as FindOfficialSourcesParams["searchTool"],
        topic: "exam" as const,
      },
    })),
  ),
  ...SYLLABI.map((syllabus) => ({
    expected: syllabus.expected,
    id: `${syllabus.id}:parallel`,
    language: syllabus.language,
    userInput: { plan: syllabus.plan, searchTool: "parallel" as const, topic: "syllabus" as const },
  })),
  ...LAWS.map((law) => ({
    expected: law.expected,
    id: `${law.id}:parallel`,
    language: law.language,
    userInput: { plan: law.plan, searchTool: "parallel" as const, topic: "regulation" as const },
  })),
  ...GUIDELINES.map((guideline) => ({
    expected: guideline.expected,
    id: `${guideline.id}:parallel`,
    language: guideline.language,
    userInput: {
      plan: guideline.plan,
      searchTool: "parallel" as const,
      topic: "guideline" as const,
    },
  })),
  ...UPLOADS.map((upload) => ({
    expected: upload.expected,
    id: `${upload.id}:parallel`,
    language: upload.language,
    userInput: { plan: upload.plan, searchTool: "parallel" as const },
  })),
  ...COPIES.map((exam) => ({
    expected: exam.expected,
    id: `${exam.id}:parallel`,
    language: exam.language,
    userInput: {
      plan: exam.plan,
      searchTool: "parallel" as const,
      topic: "exam" as const,
      unreadable: exam.unreadable,
    },
  })),
];
