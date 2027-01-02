import { type TestCase } from "@/lib/types";
import { type EvalDocument, type ExtractionEvalInput } from "./generate";
import { type ExtractionExpected } from "./task";

const OAB_47_NOTICE = {
  title: "Edital de abertura do 47º Exame de Ordem Unificado",
  url: "https://s.oab.org.br/arquivos/2026/05/3578986c-fb9e-42ed-b68b-9a5131c86c9a.pdf",
};

export const OAB_48_NOTICE = {
  title: "Edital de abertura do 48º Exame de Ordem Unificado",
  url: "https://s.oab.org.br/arquivos/2026/09/fb43fb37-838e-4d33-a863-99fa1f98b921.pdf",
};

export const CGU_2026_NOTICE = {
  title: "Edital nº 1 – CGU 2026 – Auditor Federal de Finanças e Controle (atualizado)",
  url: "https://cdn.cebraspe.org.br/concursos/CGU_26_AFFC/arquivos/FDEEFB41D8ACD48AB369A9915EA1A48C67389EC91427E98F6F264E19B1F63FB9.pdf",
};

export const UPSC_CSE_2026_NOTICE = {
  pin: {
    format: "pdf",
    sha256: "f68a7de905ff05c6ab76c6bc03ddd5ee2b835e5150f46c8760fd6eb4df82dce2",
  },
  title: "Civil Services Examination 2026 notice",
  url: "https://upsc.gov.in/uploads/2026/05/Civil-Services-Preliminary-Examination-2026-Notice-E.pdf",
} as const;

const ENEM_WRITING_GUIDE = {
  title: "A redação no Enem 2025: cartilha do participante",
  url: "https://download.inep.gov.br/publicacoes/institucionais/avaliacoes_e_exames_da_educacao_basica/a_redacao_no_enem_2025_cartilha_do_participante.pdf",
};

export const ENEM_SCALE = [0, 40, 80, 120, 160, 200];

export const UNESP_2026_MANUAL = {
  title: "Vestibular Unesp 2026 – Manual do Candidato",
  url: "https://vestibular.unesp.br/Home/manualdocandidato/vestibular-unesp-2026----manual-do-candidato.pdf",
};

const UNESP_FIRST = "Conhecimentos Gerais";
const UNESP_SECOND = "Conhecimentos Específicos e Redação";

const UNESP_AREAS = ["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"];

/** Every module Ceneval's EXANI-II page lists: the university sets two of them for each degree. */
const EXANI_MODULES = [
  "Administración",
  "Aritmética",
  "Biología",
  "Cálculo diferencial e integral",
  "Ciencias de la salud",
  "Derecho",
  "Economía",
  "Filosofía",
  "Física",
  "Historia",
  "Literatura",
  "Matemáticas financieras",
  "Premedicina",
  "Probabilidad y estadística",
  "Psicología",
  "Química",
  "Ciencias experimentales",
  "Ciencias sociales",
];

/** The documents production's FE reading read, which it read as five compulsory subjects. */
export const FE_DOCUMENTS = [
  {
    title: "NCEES Examinee Guide (November 2026)",
    url: "https://ncees.org/wp-content/uploads/2026/11/NCEESExamGuide_November-2026_3.pdf",
  },
  { title: "FE Exam | NCEES", url: "https://ncees.org/exams/fe-exam/" },
  {
    title: "FE Civil CBT Exam Specifications",
    url: "https://ncees.org/wp-content/uploads/2022/09/FE-Civil-CBT-specs-1.pdf",
  },
  {
    title: "FE Mechanical CBT Exam Specifications",
    url: "https://ncees.org/wp-content/uploads/FE-Mechanical-CBT-specs.pdf",
  },
  {
    title: "FE Electrical and Computer CBT Exam Specifications",
    url: "https://ncees.org/wp-content/uploads/FE-Electrical-and-Computer-CBT-specs.pdf",
  },
  {
    title: "FE Chemical CBT Exam Specifications",
    url: "https://ncees.org/wp-content/uploads/FE-Che-CBT-specs.pdf",
  },
  {
    title: "FE Other Disciplines CBT Exam Specifications",
    url: "https://ncees.org/wp-content/uploads/2022/09/FE-Other-Disciplines-CBT-specs.pdf",
  },
];

/** The documents production's SAT readings read, with the domain tables in the framework and overview. */
export const SAT_DOCUMENTS = [
  {
    title: "SAT Weekend Student Guide",
    url: "https://satsuite.collegeboard.org/media/pdf/sat-student-guide.pdf",
  },
  {
    title: "Assessment Framework for the Digital SAT Suite",
    url: "https://satsuite.collegeboard.org/media/pdf/assessment-framework-for-digital-sat-suite.pdf",
  },
  {
    title: "The Digital SAT Suite of Assessments Specifications Overview",
    url: "https://satsuite.collegeboard.org/media/pdf/digital-sat-test-spec-overview.pdf",
  },
  {
    title: "SAT Suite Test Dates and Deadlines – SAT Suite | College Board",
    url: "https://satsuite.collegeboard.org/sat/dates-deadlines",
  },
  {
    title: "How the SAT Is Structured – SAT Suite | College Board",
    url: "https://satsuite.collegeboard.org/sat/whats-on-the-test/structure",
  },
  {
    title: "SAT Registration and Test Day Checklist",
    url: "https://satsuite.collegeboard.org/media/pdf/digital-sat-registration-test-day-guide.pdf",
  },
  {
    title: "SAT Suite Important Dates Flyer",
    url: "https://satsuite.collegeboard.org/media/pdf/sat-suite-calendar-flyer.pdf",
  },
];

/** An invented notice whose two papers every candidate sits have the same count and plain names. */
const TWO_PAPERS_NOTICE = `NATIONAL TECHNICAL CERTIFICATE IN ACCOUNTING – 2027 EXAMINATION REGULATIONS

3 STRUCTURE OF THE EXAMINATION
3.1 The examination consists of Paper 1 and Paper 2, taken on the same day with a one-hour break between them.
3.2 Paper 1: 80 multiple-choice questions, 2 hours.
3.3 Paper 2: 80 multiple-choice questions, 2 hours.
3.4 A candidate's result is the total of the marks in both papers, out of 160.
4 DATES
4.1 The examination will be held on 14 June 2027.

ANNEX A – SYLLABUS
Paper 1: 1 Double-entry bookkeeping. 2 Bank reconciliations. 3 Financial statements.
Paper 2: 1 Cost accounting. 2 Budgeting. 3 Variance analysis.`;

/** An invented notice whose written test states its lines but no scale or grading rule. */
const NO_SCALE_NOTICE = `PREFEITURA MUNICIPAL DE VALE ALTO
EDITAL Nº 3/2026 – CONCURSO PÚBLICO PARA O CARGO DE ASSISTENTE ADMINISTRATIVO

5 DAS PROVAS
5.1 O concurso será composto de prova objetiva e de prova discursiva, aplicadas no mesmo dia, com duração total de 4 horas.
5.2 A prova objetiva terá 40 questões de múltipla escolha, com cinco alternativas cada, sobre Língua Portuguesa (15 questões), Noções de Informática (10 questões) e Conhecimentos Específicos (15 questões).
5.3 A prova discursiva consistirá na redação de um texto dissertativo, com extensão máxima de 30 linhas, sobre tema de atualidade relacionado à administração pública municipal.
5.4 A prova discursiva será corrigida apenas para os candidatos classificados na prova objetiva até a 50ª posição.
6 DO CRONOGRAMA
6.1 As provas serão aplicadas em 15 de março de 2027.`;

/** Every specialty of the TJPB notice, each one test of 40 questions a candidate picks at registration. */
const TJPB_TI_SPECIALTIES = [
  "Desenvolvimento de Sistemas",
  "Banco de Dados",
  "Infraestrutura de TI",
  "Governança de TI",
  "Segurança da Informação",
  "Inteligência Artificial",
  "Ciência e Análise de Dados",
];

const TJPB_SPECIALTIES = ["Judiciária", ...TJPB_TI_SPECIALTIES, "Contabilidade"];

/** CACD 2026's written tests of the second phase, each with two tasks (item 6.2). */
const CACD_WRITTEN_TESTS = [
  "Língua Portuguesa",
  "Língua Inglesa",
  "História do Brasil",
  "Geografia",
  "Política Internacional",
  "Economia",
  "Direito",
];

/** The documents production read for the Canadian private pilot exam, which it saved with no sections or formats. */
const TRANSPORT_CANADA_DOCUMENTS = [
  {
    title: "Study and Reference Guides/Sample Examinations",
    url: "https://tc.canada.ca/en/aviation/licensing-pilots-personnel/flight-crew-licences-permits-ratings/study-reference-guides-sample-examinations",
  },
  {
    title:
      "Study and Reference Guide for Written Examinations for the Commercial Pilot Licence – Aeroplane – TP 12881E (Seventh Edition)",
    url: "https://tc.canada.ca/sites/default/files/2026-08/FINAL%20v1.3%20CPL%20EN%20-%20August%202026%20-%20TP12881E%20Seventh%20Edition.pdf",
  },
  {
    title:
      "Study and Reference Guide for Written Examinations for the Private Pilot Licence Aeroplane – TP 12880E",
    url: "https://tc.canada.ca/sites/default/files/2025-07/TP_12880_E.pdf",
  },
  {
    title:
      "Civil Aviation - Sample Examination - Recreational Pilot Permit and Private Pilot Licence - Aeroplane - TP 13014",
    url: "https://tc.canada.ca/en/aviation/publications/civil-aviation-sample-examination-recreational-pilot-permit-private-pilot-licence-aeroplane-tp-13014",
  },
  {
    title:
      "Aeronautical Information Manual TP 14371E – LRA — Licensing, Registration and Airworthiness",
    url: "https://tc.canada.ca/sites/default/files/2026-03/aim-2026-1_lra_en.pdf",
  },
];

export const EGE_PHYSICS_DOCUMENTS = [
  {
    title: "Документы, определяющие структуру и содержание КИМ ЕГЭ 2027 года по физике",
    url: "https://doc.fipi.ru/ege/demoversii-specifikacii-kodifikatory/2027/fi_11_2027.zip",
  },
  {
    title: "Демоверсии, спецификации, кодификаторы ЕГЭ 2027 года",
    url: "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
  },
];

/** The notice's page in the official gazette, whose syllabus is past the text a reading is sent, and its PDF. */
export const BCB_2026_AUDITOR_DOCUMENTS = [
  {
    pin: {
      format: "page",
      sha256: "af8fee94325fda6fd64e18b46f30c7c8bde92b840fb227ad1fa5704d1555eb06",
    },
    title: "Edital nº 1/2026, de 24 de dezembro de 2026 — Auditor do Banco Central do Brasil",
    url: "https://www.in.gov.br/en/web/dou/-/edital-n-1/2026-de-24-de-dezembro-de-2026-752803951",
  },
  {
    pin: {
      format: "pdf",
      sha256: "74da37ce577b2c551cd4fd5fdfa562f6c55dd15e45c9be93ced87dea84f4d16f",
    },
    title:
      "Edital nº 1/2026 — Concurso Público para Provimento de Vagas no Cargo de Auditor do Banco Central do Brasil",
    url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-auditor_bcn-2026.pdf",
  },
] satisfies [EvalDocument, EvalDocument];

/** The disciplines item 10.2's table gives the profile, which its syllabus numbers from 1 to 8. */
export const BCB_2026_DATA_DISCIPLINES = [
  "Fundamentos, arquitetura, modelagem e bancos de dados",
  "Programação e engenharia de software aplicada a dados",
  "Engenharia, integração e processamento de dados",
  "Probabilidade, estatística, econometria e inferência",
  "Análise, inteligência de negócios e visualização de dados",
  "Aprendizado de máquina, ciência de dados e inteligência artificial",
  "Qualidade, governança, privacidade, segurança, ética e IA responsável",
  "Inteligência de decisão, setor público e contexto institucional",
];

export const TEST_CASES: TestCase<ExtractionExpected, ExtractionEvalInput>[] = [
  {
    expected: {
      facts: [
        {
          kind: "choice",
          options: [
            "Supervisão",
            "Política Econômica",
            "Inteligência de Dados",
            "Segurança Cibernética",
          ],
        },
        // The table's column says "PONTOS", item 10.2 says it gives each discipline's number of
        // questions, and item 10.1 gives 90 questions 90 points.
        { kind: "subject", name: "Língua Portuguesa", onlyFor: [], questions: 10 },
        { kind: "subject", name: "Língua Inglesa", onlyFor: [], questions: 8 },
        { kind: "subject", name: "Raciocínio Lógico Matemático", onlyFor: [], questions: 6 },
        { kind: "subject", name: "Legislação e Ética", onlyFor: [], questions: 6 },
        { kind: "subject", name: "Supervisão", questions: 60 },
        { kind: "subject", name: "Inteligência de Dados", questions: 60 },
        {
          domains: [
            "Contabilidade de instituições financeiras",
            "Supervisão do sistema financeiro nacional e do sistema de pagamentos brasileiro",
            "Direito administrativo, comercial, empresarial e penal",
            "Finanças",
          ],
          kind: "domains",
          part: "Supervisão",
        },
        {
          domains: ["Macroeconomia", "Microeconomia", "Finanças", "Estatística e Econometria"],
          kind: "domains",
          part: "Política Econômica",
        },
        { domains: BCB_2026_DATA_DISCIPLINES, kind: "domains", part: "Inteligência de Dados" },
        { kind: "questionCount", value: 90 },
        { format: "multipleChoice", kind: "format", share: 1 },
        { count: 2, kind: "writtenTask", lines: 30, points: 20 },
        { count: 2, kind: "writtenTasks" },
      ],
    },
    id: "bcb-2026-auditor-profiles",
    language: "pt",
    origin: "production",
    userInput: {
      documents: BCB_2026_AUDITOR_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil, Auditor",
    },
  },
  {
    expected: {
      facts: [
        { kind: "choice", options: TJPB_SPECIALTIES },
        { kind: "subject", name: "Língua Portuguesa", onlyFor: [], questions: 10 },
        // Item 10.8.3 gives each group of specialties its own general module.
        { kind: "subject", name: "Ética", onlyFor: ["Judiciária"], questions: 5 },
        {
          kind: "subject",
          name: "Informática",
          onlyFor: ["Judiciária", "Contabilidade"],
          questions: 5,
        },
        { kind: "subject", name: "Raciocínio", onlyFor: ["Contabilidade"], questions: 5 },
        { kind: "subject", name: "Raciocínio", onlyFor: TJPB_TI_SPECIALTIES, questions: 10 },
        // Annex I gives Contabilidade's logic subject a syllabus of its own.
        {
          kind: "topic",
          onlyFor: ["Contabilidade"],
          subject: "Raciocínio",
          topic: "1. Estruturas lógicas",
        },
        {
          kind: "topic",
          onlyFor: TJPB_TI_SPECIALTIES,
          subject: "Raciocínio",
          topic: "1. Conjuntos numéricos",
        },
        { kind: "questionCount", value: 60 },
        { format: "multipleChoice", kind: "format" },
        { kind: "scoring", method: "raw" },
        { kind: "topic", subject: "Judiciária", topic: "2. Princípios fundamentais" },
        // A later item of the block the notice gives every TI specialty, so each one keeps all of it.
        { kind: "topic", subject: "Infraestrutura de TI", topic: "Engenharia de requisitos" },
        { kind: "topic", subject: "Governança de TI", topic: "Engenharia de requisitos" },
        // Item 10.7: the case study is on the specific knowledge of each candidate's own specialty.
        // 10.7.3 e) zeroes an answer not written in blue or black pen, so it's handwritten.
        {
          count: 1,
          drawsOn: "Conhecimentos Específicos",
          handwritten: true,
          kind: "writtenTask",
          lines: 30,
          points: 40,
        },
      ],
    },
    id: "tjpb-2026-analista-specialties",
    language: "pt",
    origin: "production",
    userInput: {
      documents: [
        {
          title:
            "Edital nº 01/2026 - Concurso Público para Ingresso no Quadro de Pessoal do Tribunal de Justiça do Estado da Paraíba (retificado em 12/11/2026)",
          url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-retificado-tjpb_11.11.pdf",
        },
      ],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Air Law" },
        { kind: "subject", name: "Navigation" },
        { kind: "subject", name: "Meteorology" },
        { kind: "subject", name: "Aeronautics" },
        { kind: "questionCount", value: 100 },
        { kind: "timeLimit", minutes: 180 },
        { format: "multipleChoice", kind: "format" },
        { kind: "section", minutes: 180, questions: 100 },
        { kind: "totalMinimum", minimum: { unit: "percent", value: 60 } },
        { kind: "scoredPart", minimum: { unit: "percent", value: 60 }, part: ["Air Law"] },
      ],
      // The commercial pilot guide's supplementary tests don't divide the private exam's 100 questions.
      separateTests: "document-2",
    },
    id: "transport-canada-private-pilot",
    language: "en",
    origin: "production",
    userInput: {
      documents: TRANSPORT_CANADA_DOCUMENTS,
      exam: "Transport Canada pilot knowledge examination",
    },
  },
  {
    expected: {
      facts: [
        { kind: "choice", options: ["Chemical", "Civil", "Electrical and Computer", "Mechanical"] },
        { kind: "questionCount", value: 110 },
      ],
    },
    id: "fe-one-discipline",
    language: "en",
    origin: "production",
    userInput: { documents: FE_DOCUMENTS, exam: "FE Exam" },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Механика" },
        { kind: "subject", name: "Электродинамика" },
        { kind: "subject", name: "Квантовая физика" },
        /** The paper both parts share is no subject: its long-answer tasks draw on the four above. */
        { kind: "noSubject", name: "Экзаменационная работа" },
        { kind: "questionCount", value: 26 },
        { in: "mock", kind: "questionCount", value: 20 },
        { kind: "section", minutes: 235, questions: 20 },
        { kind: "sharedClock" },
        { kind: "writtenTask", points: 2 },
        { kind: "writtenTask", points: 3 },
        { count: 1, kind: "writtenTask", points: 4 },
        // Every EGE form is filled in black ink, so each long answer is handwritten.
        { count: 6, handwritten: true, kind: "writtenTasks" },
        { kind: "scale", max: 100, min: 0, scores: null },
        /** Tasks 5, 6, 9, 10, 14, 15, 17 and 18 earn 2 points. */
        { kind: "markingRow", part: [], points: 2 },
        { kind: "timeLimit", minutes: 235 },
      ],
    },
    id: "ege-physics-paper-2027",
    language: "ru",
    userInput: { documents: EGE_PHYSICS_DOCUMENTS, exam: "ЕГЭ, Физика" },
  },
  {
    expected: {
      facts: [
        { exact: true, kind: "subject", name: "Механика" },
        { exact: true, kind: "subject", name: "Молекулярная физика и термодинамика" },
        { exact: true, kind: "subject", name: "Электродинамика" },
        { exact: true, kind: "subject", name: "Квантовая физика" },
      ],
    },
    id: "ege-physics-paper-2027-named-before",
    language: "ru",
    userInput: {
      documents: EGE_PHYSICS_DOCUMENTS,
      exam: "ЕГЭ, Физика",
      /** The documents name the section both ways; a reading alone writes the shorter name. */
      namedSubjects: [
        "Механика",
        "Молекулярная физика и термодинамика",
        "Электродинамика",
        "Квантовая физика",
      ],
    },
  },
  {
    expected: {
      facts: [
        {
          kind: "scale",
          max: 100,
          min: 0,
          scores: [
            0, 2, 4, 6, 8, 9, 11, 13, 14, 16, 17, 19, 20, 21, 23, 24, 25, 27, 28, 29, 31, 32, 33,
            35, 36, 37, 38, 40, 41, 42, 43, 44, 46, 47, 48, 49, 50, 51, 53, 54, 55, 56, 57, 58, 59,
            61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 81, 81, 82,
            83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 97, 98, 99, 100,
          ],
        },
      ],
    },
    id: "regents-physics-june-2025",
    language: "en",
    userInput: {
      documents: [
        {
          title: "Regents Examination in Physical Setting/Physics, June 2025",
          url: "https://www.nysedregents.org/physics/625/phys62025-exam.pdf",
        },
        {
          title: "Physical Setting/Physics Conversion Chart, June 2025",
          url: "https://www.nysedregents.org/physics/625/phys62025-cc.pdf",
        },
      ],
      exam: "Regents Examination in Physical Setting/Physics, June 2025",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Paper 1", questions: 80 },
        { kind: "subject", name: "Paper 2", questions: 80 },
        { kind: "noChoice" },
        { kind: "questionCount", value: 160 },
      ],
    },
    id: "two-equal-papers-not-a-choice",
    language: "en",
    userInput: {
      documents: [{ text: TWO_PAPERS_NOTICE, title: "Examination regulations 2027" }],
      exam: "National Technical Certificate in Accounting",
    },
  },
  {
    expected: {
      facts: [
        { count: 1, criteriaTotal: 35, kind: "writtenTask" },
        { kind: "writtenTask", limits: 1 },
        { kind: "writtenTask", zeroing: true },
        /** Each factual error takes a point off one criterion, which no sheet field holds. */
        { kind: "writtenTask", total: false },
      ],
    },
    id: "matura-2025-polski-rozszerzony-scoring-rules",
    language: "pl",
    userInput: {
      documents: [
        {
          title:
            "Zasady oceniania rozwiązań zadań: egzamin maturalny, język polski, poziom rozszerzony, 21 maja 2025",
          url: "https://oke.poznan.pl/files/cms/875/mpop_r0_200_2505_zasady.pdf",
        },
      ],
      exam: "Egzamin maturalny z języka polskiego, poziom rozszerzony",
    },
  },
  {
    expected: {
      facts: [
        // P4 grades written Portuguese across its two answers.
        { kind: "noSubject", name: "Língua Portuguesa" },
        { count: 2, kind: "writtenTasks" },
        { kind: "scoring", method: "wrongCancelsRight" },
        { groups: ["P1", "P2", "P3", "P4"], kind: "groupedSubjects" },
        { kind: "subject", name: "Prova discursiva" },
        { kind: "markingRow", part: ["P3"], points: 2, wrongPoints: 2 },
        { kind: "scoredPart", minimum: { unit: "points", value: 8 }, part: ["P1"], questions: 40 },
        { kind: "scoredPart", minimum: { unit: "points", value: 12 }, part: ["P2"], questions: 40 },
        { kind: "scoredPart", minimum: { unit: "points", value: 54 }, part: ["P3"], questions: 90 },
        { kind: "scoredPart", minimum: { unit: "points", value: 50 }, part: ["P4", "discursiva"] },
        { kind: "totalMinimum", minimum: { unit: "points", value: 78 } },
        { kind: "finalShare", parts: ["P1", "P2", "P3"], share: 0.5 },
        { kind: "finalShare", parts: ["discursiva"], share: 0.5 },
        { kind: "session", mentions: "manhã" },
        { kind: "session", mentions: "tarde" },
        { count: 1, drawsOn: "P2", handwritten: true, kind: "writtenTask", lines: 30, points: 30 },
        {
          combination: null,
          criterionPoints: [30],
          kind: "writtenTask",
          points: 30,
          scales: [null],
          total: true,
        },
        {
          kind: "writtenTask",
          language: { factor: 6, method: "errorsPerLine" },
          points: 30,
          rounding: true,
        },
        { kind: "writtenTask", points: 30, zeroKinds: ["blank", "offTopic"], zeroing: true },
        { count: 1, drawsOn: "P3", handwritten: true, kind: "writtenTask", lines: 60, points: 70 },
        {
          combination: null,
          criterionPoints: [70],
          kind: "writtenTask",
          points: 70,
          scales: [null],
          total: true,
        },
        {
          kind: "writtenTask",
          language: { factor: 14, method: "errorsPerLine" },
          points: 70,
          rounding: true,
        },
        { kind: "writtenTask", points: 70, zeroKinds: ["blank", "offTopic"], zeroing: true },
      ],
    },
    id: "cgu-2026-affc-ti-points",
    language: "pt",
    userInput: {
      documents: [CGU_2026_NOTICE],
      exam: "CGU 2026, Auditor Federal de Finanças e Controle, TI – Desenvolvimento de Sistemas",
    },
  },
  {
    expected: {
      facts: [
        { kind: "scoring", method: "wrongCancelsRight" },
        { kind: "markingRow", part: ["Paper I"], points: 2, wrongPoints: 2 / 3 },
        { kind: "markingRow", part: ["Paper II", "CSAT"], points: 2.5, wrongPoints: 2.5 / 3 },
        { kind: "scoredPart", maxPoints: 200, part: ["Paper I"] },
        {
          kind: "scoredPart",
          minimum: { unit: "percent", value: 33 },
          part: ["Paper II", "CSAT"],
          qualifying: true,
        },
        { kind: "totalMinimum", minimum: null },
      ],
    },
    id: "upsc-cse-2026-prelims-points-pinned",
    language: "en",
    userInput: {
      documents: [UPSC_CSE_2026_NOTICE],
      exam: "UPSC Civil Services (Preliminary) Examination 2026",
    },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 180 },
        { date: "2026-11-08", dateKind: "exam", kind: "date" },
        { date: "2026-11-15", dateKind: "exam", kind: "date" },
        { date: "2026-06-05", dateKind: "registrationEnd", kind: "date" },
        { kind: "subject", name: "Linguagens", questions: 45 },
        { kind: "subject", name: "Matemática", questions: 45 },
        { kind: "choice", options: ["Inglês", "Espanhol"], partOf: "Linguagens" },
        { format: "multipleChoice", kind: "format" },
        { format: "essay", kind: "format" },
        { kind: "scoring", method: "itemResponseTheory" },
        { kind: "timeLimit", minutes: 330 },
        { kind: "timeLimit", minutes: 300 },
        { kind: "testedLanguage", language: null },
        { kind: "sharedClock" },
        { kind: "oneDatePerCandidate", value: false },
        { count: 1, kind: "writtenTask", lines: 30, points: 1000, total: true },
        { kind: "writtenTask", points: 1000, scales: Array.from({ length: 5 }, () => ENEM_SCALE) },
        {
          kind: "writtenTask",
          points: 1000,
          zeroKinds: ["blank", "offTopic", "tooFewLines", "wrongForm"],
        },
      ],
    },
    id: "enem-2026",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Edital Inep nº 64, de 21 de maio de 2026 (Enem 2026)",
          url: "http://www.abmes.org.br/arquivos/legislacoes/Edital-inep-064-2026-05-21.pdf",
        },
        ENEM_WRITING_GUIDE,
      ],
      exam: "ENEM",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Ciências da Natureza e suas Tecnologias" },
        {
          kind: "topic",
          subject: "Ciências da Natureza e suas Tecnologias",
          topic: "Moléculas, células e tecidos",
        },
        {
          kind: "topic",
          subject: "Ciências da Natureza e suas Tecnologias",
          topic: "Hereditariedade e diversidade da vida",
        },
        {
          kind: "topic",
          subject: "Matemática e suas Tecnologias",
          topic: "Conhecimentos numéricos",
        },
        {
          kind: "topic",
          subject: "Ciências Humanas e suas Tecnologias",
          topic: "Diversidade cultural, conflitos e vida em sociedade",
        },
      ],
    },
    id: "enem-2026-matriz",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Matriz de Referência Enem",
          url: "https://download.inep.gov.br/download/enem/matriz_referencia.pdf",
        },
      ],
      exam: "ENEM",
    },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 150 },
        { kind: "section", questions: 35 },
        { kind: "section", questions: 45 },
        { kind: "section", questions: 70 },
        { format: "trueFalse", kind: "format" },
        { kind: "scoring", method: "wrongCancelsRight" },
        { kind: "wrongPenalty", value: 1 },
        { kind: "timeLimit", minutes: 240 },
        { date: "2026-11-22", dateKind: "exam", kind: "date" },
        { date: "2026-08-26", dateKind: "registrationStart", kind: "date" },
        { date: "2026-09-17", dateKind: "registrationEnd", kind: "date" },
      ],
    },
    id: "tcdf-2026",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Edital nº 1 – TCDF/ANACE, de 8 de julho de 2026",
          url: "https://cdn.cebraspe.org.br/concursos/tc_df_26_analista/arquivos/7971F586B9A9CE2C60801C731D8A1CD87F4C5136CA1F1E346C27C5C743773A73.pdf",
        },
      ],
      exam: "Concurso TCDF, Analista Administrativo de Controle Externo",
    },
  },
  {
    expected: {
      facts: [
        // P4 grades written Portuguese across its two answers.
        { kind: "noSubject", name: "Língua Portuguesa" },
        { count: 2, kind: "writtenTasks" },
        {
          kind: "choice",
          options: [
            "Auditoria",
            "Ciência de Dados",
            "Infraestrutura",
            "Desenvolvimento de Sistemas",
          ],
        },
        { kind: "subject", name: "Desenvolvimento de Sistemas", questions: 90 },
        { group: "P3", kind: "group", subject: "Desenvolvimento de Sistemas" },
        {
          kind: "topic",
          subject: "Desenvolvimento de Sistemas",
          topic: "1.2 Requisitos funcionais e não funcionais",
        },
        {
          kind: "topic",
          subject: "Infraestrutura",
          topic:
            "1.1 Modelos TCP/IP e OSI; IPv4 e IPv6, DNS, DHCP, roteamento, segmentação, balanceamento e qualidade de serviço",
        },
        { group: "P1", kind: "group", subject: "Estado, Democracia, Direitos e Ciência Política" },
        { group: "P2", kind: "group", subject: "Fundamentos de Auditoria Governamental" },
        {
          groups: ["P2"],
          kind: "subjectGroups",
          subject: "Fundamentos de Auditoria Governamental",
        },
      ],
    },
    id: "cgu-2026-auditor-specialties",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Edital nº 1 – CGU – AFFC, de 8 de outubro de 2026 (versão atualizada)",
          url: "https://cdn.cebraspe.org.br/concursos/cgu_26_affc/arquivos/FDEEFB41D8ACD48AB369A9915EA1A48C67389EC91427E98F6F264E19B1F63FB9.pdf",
        },
      ],
      exam: "Concurso CGU 2026, Auditor Federal de Finanças e Controle",
    },
  },
  {
    expected: {
      facts: [
        { date: "2027-01-17", dateKind: "exam", kind: "date" },
        { format: "trueFalse", kind: "format" },
        { kind: "scoring", method: "wrongCancelsRight" },
        { kind: "section", minutes: 300, questions: 180 },
        { kind: "subject", name: "Língua Portuguesa" },
        { kind: "subject", name: "Linguística" },
        { kind: "subject", name: "Ciência Política" },
        { group: "P1", kind: "group", subject: "Língua Portuguesa" },
        { group: "P2", kind: "group", subject: "Linguística" },
        { group: "P2", kind: "group", subject: "Ciência Política" },
        { kind: "noChoice" },
        // Both are on "conhecimentos específicos do cargo", the subjects of P2.
        { count: 2, drawsOn: "P2", kind: "writtenTask", lines: 20, points: 15 },
        { count: 1, drawsOn: "P2", kind: "writtenTask", lines: 50, points: 30 },
        { count: 3, kind: "writtenTasks" },
        {
          kind: "topic",
          subject: "Língua Portuguesa",
          topic: "5.7 Emprego do sinal indicativo de crase",
        },
        {
          kind: "topic",
          subject: "Língua Portuguesa",
          topic: "6.4 Reescrita de textos de diferentes gêneros e níveis de formalidade",
        },
        {
          kind: "topic",
          subject: "Linguística",
          topic: "12 Noções básicas de lógica: conectivos, argumentos e notação",
        },
        {
          kind: "topic",
          subject: "Ciência Política",
          topic: "11 História do voto e dos partidos no Brasil",
        },
      ],
    },
    id: "camara-2026-registro-redacao",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Edital nº 1 – Câmara dos Deputados, de 2 de outubro de 2026",
          url: "https://cdn.cebraspe.org.br/concursos/CD_26_ANALISTA/arquivos/BBE30D016054F40651E36AC7B302C3425BD148A39675CA840A5A0CCBFBB5F0F1.pdf",
        },
      ],
      exam: "Câmara dos Deputados, Analista Legislativo – Registro e Redação",
    },
  },
  {
    expected: {
      facts: [
        { kind: "section", minutes: 300, questions: 80 },
        { format: "multipleChoice", kind: "format" },
        { kind: "scoring", method: "raw" },
        { kind: "timeLimit", minutes: 300 },
        { date: "2026-06-01", dateKind: "registrationStart", kind: "date" },
        { date: "2026-06-08", dateKind: "registrationEnd", kind: "date" },
        { date: "2026-09-06", dateKind: "exam", kind: "date" },
        { date: "2026-10-18", dateKind: "exam", kind: "date" },
        { date: "2026-12-03", dateKind: "results", kind: "date" },
      ],
    },
    id: "oab-47",
    language: "pt",
    userInput: { documents: [OAB_47_NOTICE], exam: "47º Exame de Ordem Unificado (OAB)" },
  },
  {
    expected: {
      facts: [
        { kind: "section", minutes: 300 },
        { kind: "session", mentions: "13" },
        {
          count: 1,
          criterionPoints: [5],
          handwritten: true,
          kind: "writtenTask",
          language: null,
          lines: null,
          points: 5,
          rounding: false,
          scales: [null],
          total: true,
        },
        {
          kind: "writtenTask",
          points: 5,
          zeroKinds: ["blank", "offTopic", "wrongForm"],
          zeroing: true,
        },
        {
          count: 4,
          criterionPoints: [1.25],
          handwritten: true,
          kind: "writtenTask",
          lines: 30,
          points: 1.25,
          total: true,
        },
      ],
    },
    id: "oab-47-2a-fase-written",
    language: "pt",
    userInput: {
      documents: [OAB_47_NOTICE],
      exam: "47º Exame de Ordem Unificado (OAB), 2ª fase: prova prático-profissional",
    },
  },
  {
    expected: {
      facts: [
        {
          count: 1,
          criterionPoints: [],
          drawsOn: null,
          handwritten: null,
          kind: "writtenTask",
          language: null,
          lines: 30,
          points: null,
          total: false,
        },
        { kind: "section", minutes: 240, questions: 40 },
        { kind: "sharedClock" },
      ],
    },
    id: "municipal-notice-written-no-scale",
    language: "pt",
    userInput: {
      documents: [{ text: NO_SCALE_NOTICE, title: "Edital nº 3/2026 – Prefeitura de Vale Alto" }],
      exam: "Concurso da Prefeitura de Vale Alto, Assistente Administrativo",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Ética" },
        { kind: "subject", name: "Direitos Humanos" },
        { kind: "subject", name: "Filosofia do Direito" },
        { kind: "subject", name: "Direito Eleitoral" },
        { kind: "subject", name: "Direito Civil" },
        { kind: "subject", name: "Direito Processual Penal" },
        { kind: "section", minutes: 300, questions: 80 },
        { format: "multipleChoice", kind: "format" },
        { date: "2027-01-10", dateKind: "exam", kind: "date" },
        { date: "2027-02-28", dateKind: "other", kind: "date" },
      ],
    },
    id: "oab-48-1a-fase",
    language: "pt",
    userInput: { documents: [OAB_48_NOTICE], exam: "OAB Exame de Ordem Unificado, 1ª fase" },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Ética" },
        { kind: "subject", name: "Direitos Humanos" },
        { kind: "subject", name: "Direito Civil" },
        { kind: "section", minutes: 300, questions: 80 },
      ],
    },
    id: "oab-48-1a-fase-told-ethics",
    language: "pt",
    userInput: {
      documents: [OAB_48_NOTICE],
      exam: "OAB Exame de Ordem Unificado, 1ª fase",
      leftOut: [
        {
          citation: {
            passage:
              "Direito Eleitoral, bem como Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB.",
            sourceId: "document-1",
          },
          kind: "missingSubject",
          name: "Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB",
        },
      ],
    },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 98 },
        // Each section is two separately timed modules, and the second adapts to the first.
        { kind: "section", minutes: 32, name: "Reading and Writing", questions: 27 },
        { kind: "section", minutes: 35, name: "Math", questions: 22 },
        { kind: "adaptive", value: true },
        { kind: "timeLimit", minutes: 134 },
        { kind: "breakAfter", minutes: 10 },
        { format: "multipleChoice", kind: "format" },
        // "four-option multiple-choice (≈75%) and student-produced response (SPR) (≈25%)"
        { format: "numeric", kind: "format", share: 0.25 },
        // The SAT Essay is a School Day add-on outside the exam's two sections.
        { format: "essay", kind: "noFormat" },
        { date: "2027-03-06", dateKind: "exam", kind: "date" },
        { date: "2027-02-19", dateKind: "registrationEnd", kind: "date" },
        { kind: "oneDatePerCandidate", value: true },
        {
          domains: [
            "Information and Ideas",
            "Craft and Structure",
            "Expression of Ideas",
            "Standard English Conventions",
          ],
          kind: "domains",
          part: "Reading and Writing",
        },
        {
          domains: [
            "Algebra",
            "Advanced Math",
            "Problem-Solving and Data Analysis",
            "Geometry and Trigonometry",
          ],
          kind: "domains",
          part: "Math",
        },
      ],
    },
    id: "sat",
    language: "en",
    origin: "production",
    userInput: { documents: SAT_DOCUMENTS, exam: "SAT" },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 48 },
        { kind: "section", minutes: 100, questions: 42 },
        { kind: "section", minutes: 90, questions: 6 },
        { kind: "timeLimit", minutes: 190 },
        { kind: "tools", mentions: "calculator" },
        { format: "multipleChoice", kind: "format" },
        { date: "2027-05-10", dateKind: "exam", kind: "date" },
      ],
    },
    id: "ap-calculus-ab-2027",
    language: "en",
    userInput: {
      documents: [
        {
          title: "AP Calculus AB: About the Exam",
          url: "https://apstudents.collegeboard.org/courses/ap-calculus-ab/assessment",
        },
        { title: "2027 AP Exam Dates", url: "https://apstudents.collegeboard.org/exam-dates" },
      ],
      exam: "AP Calculus AB 2027",
    },
  },
  {
    expected: {
      facts: [
        { kind: "timeLimit", minutes: 165 },
        { kind: "section", minutes: 30, questions: 40 },
        { kind: "section", minutes: 60, questions: 40 },
        { kind: "listeningParts", parts: 4, plays: 1, questions: 10 },
        { format: "essay", kind: "format" },
        { format: "oral", kind: "format" },
        { kind: "testedLanguage", language: "en" },
      ],
    },
    id: "ielts-academic",
    language: "en",
    userInput: {
      documents: [
        {
          title: "IELTS Academic test",
          url: "https://ielts.org/take-a-test/test-types/ielts-academic-test",
        },
        {
          title: "IELTS Academic test format in detail",
          url: "https://ielts.org/organisations/ielts-for-organisations/test-types/ielts-academic-test",
        },
      ],
      exam: "IELTS Academic",
    },
  },
  {
    expected: {
      facts: [
        { kind: "timeLimit", minutes: 165 },
        { kind: "section", minutes: 60, questions: 40 },
        { format: "essay", kind: "format" },
        { format: "oral", kind: "format" },
        { count: 1, kind: "writtenTask", lines: null, maxWords: null, minWords: 150 },
        { count: 1, kind: "writtenTask", lines: null, maxWords: null, minWords: 250 },
      ],
    },
    id: "ielts-academic-research-pages-pinned",
    language: "en",
    userInput: {
      documents: [
        {
          pin: {
            format: "page",
            sha256: "07c0392465be8da3da4ec1a219c29198b1284e2f49a379bdb6598ce356cbe751",
          },
          title: "IELTS Academic test format and sections",
          url: "https://ielts.org/take-a-test/test-types/ielts-academic-test",
        },
        {
          pin: {
            format: "page",
            sha256: "f3b4fa0c66ac7f6ba48a06bc2606e364379b8aaedfdaf670205fc0191f9a0b93",
          },
          title: "IELTS Academic: Writing test format",
          url: "https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-writing",
        },
        {
          pin: {
            format: "pdf",
            sha256: "eab717cea3230c2bc9a0888655518bd8f4fd9ca7f8b2f4bdef231e42229cb6c9",
          },
          title: "Speaking Band Descriptors",
          url: "https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-speaking-band-descriptors.pdf",
        },
        {
          pin: {
            format: "pdf",
            sha256: "12dc14251f3b0a72393760568d481572e1137ff7c45759abab1c1db57b59bdb1",
          },
          title: "Writing Band Descriptors",
          url: "https://ielts.org/cdn/ielts-downloadable-assets/ielts-guidance-and-support/ielts-guides/ielts-writing-band-descriptors.pdf",
        },
        {
          pin: {
            format: "page",
            sha256: "bb4cc191790ae74d6c7820f91dd11538735419f59b2ca324b60888f0127a4830",
          },
          title: "IELTS Academic: Reading test format",
          url: "https://ielts.org/take-a-test/test-types/ielts-academic-test/ielts-academic-format-reading",
        },
      ],
      exam: "IELTS Academic",
    },
  },
  {
    expected: {
      facts: [
        { kind: "testedLanguage", language: "en" },
        { kind: "scale", max: 90, min: 10 },
        { format: "multipleChoice", kind: "format", select: "all" },
        { format: "multipleChoice", kind: "format", partialCredit: "plusMinus", select: "all" },
      ],
    },
    id: "pte-academic",
    language: "en",
    userInput: {
      documents: [
        { title: "PTE Academic", url: "https://www.pearsonpte.com/pte-academic" },
        {
          title: "PTE Academic test format: Listening",
          url: "https://www.pearsonpte.com/pte-academic/test-format/listening",
        },
      ],
      exam: "PTE Academic",
    },
  },
  {
    expected: {
      facts: [
        { format: "multipleChoice", kind: "format", select: "all" },
        { format: "multipleChoice", kind: "format", partialCredit: "perOption", select: "all" },
        { entry: "decimals", format: "numeric", kind: "format" },
        { format: "numeric", kind: "format", share: 0.25 },
      ],
    },
    id: "jee-advanced-2026-paper-1",
    language: "en",
    userInput: {
      documents: [
        {
          title: "JEE (Advanced) 2026 Paper 1 (English)",
          url: "https://jeeadv.ac.in/documents/p1_english.pdf",
        },
      ],
      exam: "JEE Advanced 2026",
    },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 120 },
        { kind: "section", minutes: 30, questions: 50 },
        { kind: "section", minutes: 29, questions: 47 },
        { kind: "section", minutes: 23, questions: 12 },
        { kind: "section", minutes: 8, questions: 11 },
      ],
    },
    id: "toefl-ibt",
    language: "en",
    userInput: {
      documents: [
        {
          title: "TOEFL iBT Test Content and Structure",
          url: "https://www.ets.org/toefl/test-takers/ibt/about/content.html",
        },
      ],
      exam: "TOEFL iBT",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Língua Inglesa" },
        { kind: "choice", options: ["Espanhola", "Francesa"] },
        {
          groups: ["Primeira Fase", "Segunda Fase"],
          kind: "subjectGroups",
          subject: "História do Brasil",
        },
        { groups: ["Primeira Fase"], kind: "subjectGroups", subject: "História Mundial" },
        { groups: ["Segunda Fase"], kind: "subjectGroups", subject: "Língua Espanhola" },
        { count: 1, kind: "writtenTask", lines: 70, minLines: 65 },
        { count: 1, kind: "writtenTask", lines: 30, minLines: 15 },
        { count: 1, kind: "writtenTask", lines: 60, minLines: 30 },
      ],
    },
    id: "cacd-2025",
    language: "pt",
    userInput: {
      documents: [
        {
          text: [
            "EDITAL Nº 1, DE 14 DE MAIO DE 2025. CONCURSO DE ADMISSÃO À CARREIRA DE DIPLOMATA.",
            "O concurso será realizado em duas fases, ambas de responsabilidade do Cebraspe: Primeira Fase: prova objetiva, constituída de questões do tipo CERTO ou ERRADO de Língua Portuguesa, História do Brasil, História Mundial, Geografia, Língua Inglesa, Política Internacional, Economia e Direito, de caráter eliminatório; Segunda Fase: provas escritas de Língua Portuguesa, Língua Inglesa, História do Brasil, Política Internacional, Geografia, Economia, Direito e um idioma adicional (Língua Espanhola ou Língua Francesa), de caráter eliminatório e classificatório.",
            "No sistema de inscrição, o candidato deverá optar pela cidade de provas e pelo idioma adicional (Língua Espanhola ou Língua Francesa) para as provas escritas da Segunda Fase.",
            "A Segunda Fase consistirá das seguintes provas escritas: Prova | Duração | Tipo | Pontuação máxima. Língua Inglesa | 4 horas | Redação sobre tema geral, com extensão mínima de 65 linhas e máxima de 70 linhas | 70,00; Elaboração de um resumo, com extensão mínima de 15 linhas e máxima de 30 linhas | 30,00. Língua Espanhola | 4 horas | Elaboração de resumo, em espanhol, a partir de texto escrito em Língua Espanhola, com extensão mínima de 30 e máxima de 60 linhas, e de versão de um texto do português para o espanhol, com extensão mínima de 30 e máximo de 60 linhas. | 100,00. Língua Francesa | 4 horas | Elaboração de resumo, em francês, a partir de texto escrito em Língua Francesa, com extensão mínima de 30 e máxima de 60 linhas, e de versão de um texto do português para o francês, com extensão mínima de 30 e máximo de 60 linhas. | 100,00.",
          ].join("\n\n"),
          title: "Edital nº 1, de 14 de maio de 2025 (CACD 2025, Instituto Rio Branco)",
        },
      ],
      exam: "Concurso de Admissão à Carreira de Diplomata (CACD)",
    },
  },
  {
    expected: {
      facts: [
        { in: "mock", kind: "questionCount", value: 240 },
        { format: "trueFalse", kind: "format" },
        { kind: "scoring", method: "wrongCancelsRight" },
        { kind: "wrongPenalty", value: 0.25 },
        { kind: "totalMinimum", minimum: { unit: "points", value: 120 } },
        { date: "2026-03-29", dateKind: "exam", kind: "date" },
        { date: "2026-04-25", dateKind: "exam", kind: "date" },
        { date: "2026-04-26", dateKind: "exam", kind: "date" },
        { date: "2026-05-02", dateKind: "exam", kind: "date" },
        { date: "2026-05-03", dateKind: "exam", kind: "date" },
        { day: 1, kind: "section", minutes: 210 },
        { day: 2, kind: "section", minutes: 240, name: "Língua Portuguesa" },
        { day: 2, kind: "section", minutes: 300, name: "História do Brasil" },
        { day: 3, kind: "section", minutes: 240, name: "Língua Inglesa" },
        { day: 3, kind: "section", minutes: 300, name: "Geografia" },
        { day: 4, kind: "section", minutes: 300, name: "Política Internacional" },
        { day: 4, kind: "section", minutes: 300, name: "Economia" },
        { day: 5, kind: "section", minutes: 300, name: "Direito" },
        {
          count: 1,
          kind: "writtenTask",
          language: { factor: 0.5, method: "perError" },
          lines: 70,
          minLines: 65,
          points: 70,
        },
        { count: 1, kind: "writtenTask", lines: 30, minLines: null, points: 30 },
        // The "20 a 40 linhas" are the text it translates, never the answer.
        { count: 1, kind: "writtenTask", lines: null, minLines: null, points: 30 },
        { count: 2, kind: "writtenTask", lines: 60, points: 30 },
        { count: 2, kind: "writtenTask", lines: 40, points: 20 },
        { count: 1, kind: "writtenTask", lines: 60, points: 50 },
        { kind: "oneDatePerCandidate", value: false },
        ...CACD_WRITTEN_TESTS.map((name) => ({ kind: "writtenTest" as const, name, tasks: 2 })),
      ],
    },
    id: "cacd-2026-full-notice",
    language: "pt",
    userInput: {
      documents: [
        {
          title: "Edital nº 1, de 28 de janeiro de 2026 (CACD 2026, Instituto Rio Branco)",
          url: "https://cdn.cebraspe.org.br/concursos/irbr_26_diplomacia/arquivos/7FA89C5320E2811FDD1A8276DD6526120704864996EA8C6DED7A6DDB5D0987D7.pdf",
        },
      ],
      exam: "Concurso de Admissão à Carreira de Diplomata (CACD)",
    },
  },
  {
    expected: {
      facts: [
        ...UNESP_AREAS.map((subject) => ({
          groups: [UNESP_FIRST, UNESP_SECOND],
          kind: "subjectGroups" as const,
          subject,
        })),
        { groups: [UNESP_SECOND], kind: "subjectGroups", subject: "Redação" },
        { kind: "finalShare", parts: [UNESP_FIRST], share: 0.5 },
        { kind: "finalShare", parts: [UNESP_SECOND], share: 0.5 },
        { kind: "scoredPart", maxPoints: 28, part: ["Redação"] },
        { kind: "scoredPart", part: ["Conhecimentos Específicos"], questions: 36 },
        { kind: "markingRow", part: ["Conhecimentos Específicos"], points: 2 },
      ],
    },
    id: "unesp-2026-two-phases",
    language: "pt",
    userInput: { documents: [UNESP_2026_MANUAL], exam: "Vestibular Unesp 2026" },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 70 },
        { format: "multipleChoice", kind: "format" },
        { format: "essay", kind: "format" },
      ],
      usable: false,
    },
    id: "tjsp-escrevente-2025-news-page",
    language: "pt",
    userInput: {
      documents: [
        {
          title:
            "TJSP publica edital de abertura de concurso para escrevente técnico judiciário na Capital e CJs da 1ª RAJ",
          url: "https://www.tjsp.jus.br/Noticias/Noticia?codigoNoticia=108814",
        },
      ],
      exam: "Concurso TJ-SP, Escrevente Técnico Judiciário",
    },
  },
  {
    expected: {
      facts: [
        { kind: "questionCount", value: 70 },
        { kind: "subject", name: "Língua Portuguesa", questions: 16 },
        { kind: "subject", name: "Direito", questions: 30 },
        { kind: "subject", name: "Informática", questions: 9 },
        { kind: "subject", name: "Raciocínio Lógico", questions: 7 },
        { format: "multipleChoice", kind: "format" },
        { format: "essay", kind: "format" },
        { kind: "scale", max: 10, min: 0 },
        { date: "2025-12-07", kind: "date" },
      ],
      usable: true,
    },
    id: "tjsp-escrevente-2025-notice-copy",
    language: "pt",
    userInput: {
      documents: [
        {
          title:
            "TJSP publica edital de abertura de concurso para escrevente técnico judiciário na Capital e CJs da 1ª RAJ",
          url: "https://www.tjsp.jus.br/Noticias/Noticia?codigoNoticia=108814",
        },
        {
          title: "Edital TJ SP Escrevente 2025",
          url: "https://blog-static.infra.grancursosonline.com.br/wp-content/uploads/2025/08/01003721/edital-tj-sp-2025.pdf",
        },
      ],
      exam: "Concurso TJ-SP, Escrevente Técnico Judiciário",
    },
  },
  {
    expected: {
      facts: [
        { kind: "choice", options: ["Historia de España", "Filosofía"] },
        { kind: "choice", options: ["alemán", "francés", "inglés", "italiano", "portugués"] },
      ],
    },
    id: "pau-spain-ciencias",
    language: "es",
    userInput: {
      documents: [
        {
          title: "Real Decreto 534/2024 (prueba de acceso a la universidad), texto consolidado",
          url: "https://www.boe.es/buscar/act.php?id=BOE-A-2024-11858",
        },
      ],
      exam: "Prueba de Acceso a la Universidad (PAU), modalidad de Ciencias y Tecnología",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Comprensión lectora", questions: 30 },
        { kind: "subject", name: "Redacción indirecta", questions: 30 },
        { kind: "subject", name: "Pensamiento matemático", questions: 30 },
        {
          kind: "choice",
          options: ["Administración", "Biología", "Derecho", "Premedicina", "Química"],
          take: 2,
        },
      ],
    },
    id: "exani-ii-modules",
    language: "es",
    userInput: {
      documents: [
        {
          title: "Guía para el sustentante EXANI-II",
          url: "https://ingreso.uady.mx/licenciatura/docs/2_EXANI_II_guia_sustente_2023.pdf",
        },
      ],
      exam: "EXANI-II",
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Comprensión lectora", questions: 30 },
        {
          fixedPicks: [["Premedicina"], ["Ciencias experimentales", "Ciencias sociales"]],
          kind: "choice",
          options: [
            "Biología",
            "Derecho",
            "Premedicina",
            "Ciencias experimentales",
            "Ciencias sociales",
          ],
          take: 2,
        },
      ],
    },
    id: "exani-ii-module-combinations",
    language: "es",
    userInput: {
      documents: [
        {
          title: "Examen Nacional de Ingreso a la Educación Superior (EXANI-II)",
          url: "https://ceneval.edu.mx/examenes-ingreso-exani_ii/",
        },
      ],
      exam: "EXANI-II",
    },
  },
  {
    expected: {
      facts: [
        { compulsory: true, kind: "subject", name: "Język polski" },
        { compulsory: true, kind: "subject", name: "Matematyka" },
        { kind: "choice", options: ["angielski", "francuski", "niemiecki"], take: 1 },
        {
          fewest: 1,
          kind: "choice",
          options: ["Biologia", "Chemia", "Fizyka", "Geografia", "Informatyka", "Historia tańca"],
          take: 6,
        },
      ],
    },
    id: "matura-additional-subjects",
    language: "pl",
    origin: "production",
    userInput: {
      documents: [
        {
          title:
            "Informacja o sposobie organizacji i przeprowadzania egzaminu maturalnego w Formule 2023 oraz w Formule 2015 obowiązująca w roku szkolnym 2026/2027",
          url: "https://cke.gov.pl/images/_EGZAMIN_MATURALNY_OD_2023/komunikaty/2026_2027/20260820%20EM%202027%20Informacja%20fin%20p1_260911.pdf",
        },
        {
          title: "Informator o egzaminie maturalnym w Formule 2023. Część ogólna",
          url: "https://cke.gov.pl/images/_EGZAMIN_MATURALNY_OD_2023/Informatory/2026/20260820_Informator_Cz%C4%99%C5%9B%C4%87_og%C3%B3lna_EM23_wer_2027.pdf",
        },
      ],
      exam: "Matura",
    },
  },
  {
    expected: {
      facts: [
        { compulsory: true, kind: "subject", name: "Русский язык" },
        { kind: "subject", name: "Математика" },
        {
          fewest: 0,
          kind: "choice",
          options: [
            "Биология",
            "География",
            "английск",
            "испанск",
            "китайск",
            "немецк",
            "французск",
            "Информатика",
            "История",
            "Литература",
            "Обществознание",
            "Физика",
            "Химия",
          ],
          take: 13,
        },
      ],
      usable: true,
    },
    id: "ege-whole-exam-electives",
    language: "ru",
    origin: "production",
    userInput: {
      documents: [
        {
          title: "Демоверсии, спецификации, кодификаторы ЕГЭ 2027 года",
          url: "https://fipi.ru/ege/demoversii-specifikacii-kodifikatory",
        },
        {
          pin: {
            format: "pdf",
            sha256: "7190e82d1e9b8bd50a5b390f7856d4347774370816a1a0d46b949b82477bf86c",
          },
          title:
            "Порядок проведения государственной итоговой аттестации по образовательным программам среднего общего образования (Приказ Минпросвещения России и Рособрнадзора от 04.04.2023 № 233/552)",
          url: "https://doc.fipi.ru/ege/normativno-pravovye-dokumenty/Poriadok-provedeniia-GIA-11.pdf",
        },
      ],
      exam: "ЕГЭ",
    },
  },
  {
    expected: {
      facts: [
        { compulsory: true, kind: "subject", name: "Comprensión lectora", questions: 30 },
        { compulsory: true, kind: "subject", name: "Redacción indirecta", questions: 30 },
        { compulsory: true, kind: "subject", name: "Pensamiento matemático", questions: 30 },
        { kind: "choice", options: EXANI_MODULES, take: 2 },
        { kind: "subject", name: "Derecho", questions: 24 },
        { kind: "subject", name: "Economía", questions: 24 },
      ],
    },
    id: "exani-ii-modules-ceneval-page",
    language: "es",
    origin: "production",
    userInput: {
      documents: [
        {
          title: "Nivel Superior EXANI II - Ceneval",
          url: "https://ceneval.edu.mx/examenes-ingreso-exani_ii/",
        },
        {
          title:
            "Temario de las áreas transversales Examen Nacional de Ingreso a la Educación Superior EXANI-II",
          url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/Temario-de-las-areas-transversales-EXANI-II-1.pdf",
        },
        {
          title: "Guía para el sustentante EXANI-II",
          url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/EXANI-II_Guia-para-el-sustentante_2023_Universidad-Veracruzana_V2.pdf",
        },
        {
          title: "guias ceneval - Ceneval",
          url: "https://ceneval.edu.mx/instituciones-guias_ceneval/",
        },
        {
          title:
            "Módulo de conocimientos disciplinares generales de Ciencias experimentales EXANI-II",
          url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/17_Modulos-especificos-del-EXANI-II_Ciencias_experimentales.pdf",
        },
        {
          title: "EXANI-instituciones - Ceneval",
          url: "https://ceneval.edu.mx/instituciones-exani/",
        },
      ],
      exam: "EXANI-II",
    },
  },
  {
    expected: {
      facts: [
        { date: "2027-04-02", dateKind: "exam", kind: "date" },
        { date: "2027-05-22", dateKind: "exam", kind: "date" },
        { date: "2027-07-09", dateKind: "exam", kind: "date" },
        { date: "2027-10-15", dateKind: "exam", kind: "date" },
        { date: "2027-11-13", dateKind: "exam", kind: "date" },
        { date: "2027-02-10", dateKind: "registrationEnd", kind: "date" },
        { kind: "testedLanguage", language: "es" },
        { kind: "oneDatePerCandidate", value: true },
      ],
    },
    id: "dele-b2-sittings-pinned",
    language: "es",
    userInput: {
      documents: [
        {
          pin: {
            format: "page",
            sha256: "9fe026c472b057d283084ec3661d99894eb23ee87844429a93e34fec773a9cd6",
          },
          title: "Información para las convocatorias DELE y CCSE 2027",
          url: "https://cervantes.org/es/examenes/dele",
        },
        {
          pin: {
            format: "pdf",
            sha256: "9b8f6e285ba5c1be93fd8444a656455b6bb84569836bf9ea5228ec3d55023fbf",
          },
          title: "Guía de examen DELE B2",
          url: "https://pro.cervantes.es/documents/d/global/guia_examen_dele_b2_0?download=true",
        },
      ],
      exam: "DELE B2",
    },
  },
  {
    expected: {
      facts: [
        { date: "2027-04-27", dateKind: "exam", kind: "date" },
        { date: "2027-05-05", dateKind: "exam", kind: "date" },
        { date: "2027-04-30", dateKind: "exam", kind: "date" },
        { kind: "oneDatePerCandidate", value: false },
      ],
    },
    id: "abitur-bayern-2027",
    language: "de",
    userInput: {
      documents: [
        {
          title: "Prüfungen und Zeugnisse (Termine)",
          url: "https://www.km.bayern.de/termine/pruefungen-und-zeugnisse",
        },
      ],
      exam: "Abitur Bayern 2027",
    },
  },
  {
    expected: {
      facts: [
        { date: "2027-06-14", dateKind: "exam", kind: "date" },
        { date: "2027-06-15", dateKind: "exam", kind: "date" },
        { date: "2027-07-06", dateKind: "results", kind: "date" },
        { kind: "oneDatePerCandidate", value: false },
      ],
    },
    id: "bac-2027",
    language: "fr",
    userInput: {
      documents: [
        { title: "Dates du bac 2027", url: "https://www.letudiant.fr/bac/date-du-bac.html" },
      ],
      exam: "Baccalauréat général 2027",
    },
  },
  {
    expected: {
      facts: [
        { date: "2027-01-15", dateKind: "exam", kind: "date" },
        { date: "2027-01-16", dateKind: "exam", kind: "date" },
        { date: "2027-01-21", dateKind: "exam", kind: "date" },
        { date: "2027-01-11", dateKind: "registrationEnd", kind: "date" },
        { kind: "oneDatePerCandidate", value: true },
      ],
    },
    id: "mcat-2027-test-dates",
    language: "en",
    userInput: {
      documents: [
        {
          title: "2027 MCAT Calendar, Scheduling Deadlines and Score Release Dates",
          url: "https://students-residents.aamc.org/register-mcat-exam/us-mcat-calendar-scheduling-deadlines-and-score-release-dates-0",
        },
      ],
      exam: "MCAT",
    },
  },
  {
    expected: {
      facts: [
        { format: "shortAnswer", kind: "format" },
        { format: "essay", kind: "format" },
        { kind: "shortTopics" },
      ],
      usable: true,
    },
    id: "pt-class-notes-biologia-celular",
    language: "pt",
    userInput: {
      documents: [
        {
          text: 'BIOLOGIA - 1º ANO B - Prof.ª Juliana\nResumo pra prova de sexta (9/10): A CÉLULA\n\n1) Teoria celular\n- Todo ser vivo é formado por células (exceto vírus!)\n- A célula é a menor unidade da vida\n- Toda célula vem de outra célula (Virchow)\n- Hooke viu as "celas" na cortiça (1665)\n\n2) Procarionte x eucarionte\n- Procarionte: sem núcleo (DNA solto no citoplasma = nucleoide), sem organelas membranosas. Ex: bactérias\n- Eucarionte: núcleo com carioteca + organelas. Ex: animais, plantas, fungos, protozoários\n- As duas têm: membrana plasmática, citoplasma, ribossomos, DNA\n\n3) Membrana plasmática\n- Bicamada de fosfolipídios + proteínas (mosaico fluido)\n- Permeabilidade seletiva\n- Transporte passivo (sem gasto de ATP): difusão simples, difusão facilitada, osmose\n- Osmose: água vai do meio hipotônico (menos concentrado) para o hipertônico (mais concentrado)\n- Hemácia em água pura incha e estoura (hemólise); em solução muito salgada murcha\n- Transporte ativo: gasta ATP, contra o gradiente. Ex: bomba de sódio e potássio\n- Endocitose (fagocitose e pinocitose) e exocitose\n\n4) Organelas (CAI MUITO!!)\n- Mitocôndria: respiração celular, produz ATP\n- Cloroplasto: fotossíntese (só em plantas e algas)\n- Ribossomos: síntese de proteínas\n- RE rugoso: tem ribossomos, faz proteínas / RE liso: lipídios, desintoxicação\n- Complexo golgiense: modifica, empacota e secreta\n- Lisossomo: digestão intracelular\n- Vacúolo: grande na célula vegetal\n- Parede celular: célula vegetal (celulose)\n\n5) Núcleo\n- Carioteca (envoltório nuclear com poros)\n- Cromatina = DNA + proteínas\n- Nucléolo: produz ribossomos\n\n6) Vírus\n- Acelulares, só se reproduzem dentro de células (parasitas intracelulares obrigatórios)\n- Capsídeo de proteína + material genético (DNA ou RNA)\n- Antibiótico NÃO funciona contra vírus\n\nA prof disse: vai ter questão de completar a tabela das organelas e uma dissertativa sobre osmose!',
          title: "Resumo pra prova de biologia",
        },
      ],
      exam: "Prova de biologia (1º ano), a célula",
      material: true,
    },
  },
  {
    expected: {
      facts: [
        { format: "multipleChoice", kind: "format" },
        { format: "essay", kind: "format" },
        { kind: "shortTopics" },
      ],
      usable: true,
    },
    id: "en-class-notes-ap-biology-unit-2",
    language: "en",
    userInput: {
      documents: [
        {
          text: "AP Biology - Mr. Daniels - Unit 2 review (test on Thursday)\n\n1. Cell size and surface area-to-volume ratio\n- Smaller cells exchange materials faster: higher SA:V\n- Calculate SA:V for a cube (side 1 cm vs 3 cm)\n\n2. Membrane structure\n- Phospholipid bilayer, fluid mosaic model\n- Cholesterol keeps the membrane fluid at low temperatures\n\n3. Membrane transport\n- Passive: simple diffusion, facilitated diffusion, osmosis\n- Tonicity: hypotonic, isotonic, hypertonic solutions\n- Active transport uses ATP (sodium-potassium pump)\n\n4. Compartmentalization\n- Endomembrane system: ER, Golgi, lysosomes\n- Endosymbiotic theory (mitochondria and chloroplasts)\n\nTest format: 20 multiple choice questions (four choices each) plus one free-response essay where you design an experiment on osmosis in potato cores. Calculators allowed.",
          title: "Unit 2 review",
        },
      ],
      exam: "AP Biology unit 2 test",
      material: true,
    },
  },
  {
    expected: {
      facts: [
        { kind: "topic", topic: "Velocidade média" },
        { kind: "topic", topic: "Aceleração" },
        { kind: "topic", topic: "Função horária" },
        { kind: "shortTopics" },
      ],
      usable: true,
    },
    id: "pt-photo-notes-transcript-with-latex",
    language: "pt",
    userInput: {
      documents: [
        {
          text: String.raw`# Cinemática - MUV

Velocidade média: $v_m = \Delta s / \Delta t$

Aceleração: $a = \Delta v / \Delta t$ (unidade: $m/s^2$)

Função horária: $s = s_0 + v_0 \cdot t + a \cdot t^2 / 2$

Ex.: $s = 12 - 3,5 \cdot t$ → $v_0 = -3,5$ m/s

(movimento retrógrado)

Freando: $a = -2,5$ m/s² (sinal contrário ao de v)

Mov. uniformemente variado: $a$ constante $\neq 0$

Exercício 4: um carro a 20 m/s freia com $a = -2,5$ m/s². Em quanto tempo ele para?`,
          title: "Foto das anotações de física",
        },
      ],
      exam: "Prova de física (1º ano), cinemática",
      material: true,
    },
  },
  {
    expected: {
      facts: [
        { kind: "subject", name: "Electricity" },
        { kind: "topic", subject: "Electricity", topic: "Current" },
        { kind: "topic", subject: "Electricity", topic: "Ohm's law" },
        { kind: "topic", subject: "Electricity", topic: "Power" },
        { kind: "topic", subject: "Electricity", topic: "Series circuit" },
        { kind: "shortTopics" },
      ],
      usable: true,
    },
    id: "en-photo-notes-under-one-title",
    language: "en",
    userInput: {
      documents: [
        {
          text: String.raw`# Electricity - circuits

Current: $I = Q / t$ (unit: ampere)

Ohm's law: $V = I \cdot R$

Ex.: $R = 6\,\Omega$, $I = 2$ A → $V = 12$ V

Power: $P = V \cdot I$

Series circuit: same current through every resistor, $R_{total} = R_1 + R_2$

Q3: a 9 V battery drives 0.5 A. What is the resistance?`,
          title: "Photo of physics notes",
        },
      ],
      exam: "Physics test on circuits",
      material: true,
    },
  },
  {
    expected: {
      facts: [
        { kind: "topic", topic: "Boyle's law" },
        { kind: "topic", topic: "Charles's law" },
        { kind: "topic", topic: "Ideal gas law" },
        { kind: "shortTopics" },
      ],
      usable: true,
    },
    id: "en-typed-notes-with-formulas-and-a-worked-example",
    language: "en",
    userInput: {
      documents: [
        {
          text: "Chem quiz Friday - gas laws\n\nBoyle's law: P1V1 = P2V2 (constant T)\nCharles's law: V1/T1 = V2/T2, T in kelvin!\nIdeal gas law: PV = nRT, R = 0.0821 L·atm/(mol·K)\nEx: 2.0 mol at 300 K in 10 L -> P = (2.0)(0.0821)(300)/10 = 4.9 atm\nSTP: 0 °C and 1 atm, 1 mol of gas = 22.4 L\nPractice 3: a balloon goes from 2.0 L at 25 °C to 50 °C. New volume?",
          title: "Gas laws notes",
        },
      ],
      exam: "Chemistry quiz on gas laws",
      material: true,
    },
  },
];
