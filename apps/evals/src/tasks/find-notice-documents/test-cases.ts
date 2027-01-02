import { type TestCase } from "@/lib/types";
import { BCB_2026_AUDITOR_DOCUMENTS, FE_DOCUMENTS } from "../extract-exam-blueprint/test-cases";
import { CAMARA_2026_NOTICE, CNU_2025_DOCUMENTS } from "../find-exam-roles/test-cases";
import { type NoticeDocumentsEvalInput } from "./generate";
import { type NoticeDocumentsExpected } from "./task";

const [AUDITOR_PAGE, AUDITOR_PDF] = BCB_2026_AUDITOR_DOCUMENTS;

/** The search's documents for the exam with no job said, in the order production read them as one. */
const BCB_2026_DOCUMENTS = [
  AUDITOR_PAGE,
  {
    pin: {
      format: "page",
      sha256: "ea3db531d008c2fc26d60eda7e81ab55897d5fe69acf298c20e9a76c1b6728b0",
    },
    title: "Edital nº 2/2026, de 24 de dezembro de 2026 — Técnico do Banco Central do Brasil",
    url: "https://www.in.gov.br/en/web/dou/-/edital-n-2/2026-24-de-dezembro-de-2026-752812729",
  },
  AUDITOR_PDF,
  {
    pin: {
      format: "pdf",
      sha256: "5f14a326d04987c66e0cdf76f61d29a991c74ff062399b820400f07493cf965e",
    },
    title:
      "Edital nº 2/2026 — Concurso Público para Provimento de Vagas no Cargo de Técnico do Banco Central do Brasil",
    url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-tecnico_bcn-2026.pdf",
  },
  {
    title: "Concurso Público para o Banco Central do Brasil",
    url: "https://conhecimento.fgv.br/concursos/bcb26",
  },
  {
    title: "Concurso Público para o Banco Central do Brasil - Auditor do Banco Central do Brasil",
    url: "https://conhecimento.fgv.br/concursos/bcb26/auditor",
  },
  {
    title: "Concurso Público para o Banco Central do Brasil - Técnico do Banco Central do Brasil",
    url: "https://conhecimento.fgv.br/concursos/bcb26/tecnico",
  },
] satisfies NoticeDocumentsEvalInput["documents"];

/** The notice, two amendments with numbers of their own and the page that lists them all. */
const CAMARA_2026_DOCUMENTS = [
  CAMARA_2026_NOTICE,
  {
    title: "Edital nº 7 – Câmara dos Deputados – Analista Legislativo, de 18 de novembro de 2026",
    url: "https://cdn.cebraspe.org.br/concursos/CD_26_ANALISTA/arquivos/186BD316895BD9AB68874FCC0F099F9AE2FF70CF7D00A10A8C69669E69DF2DFA.pdf",
  },
  {
    title: "Edital nº 5 – Câmara dos Deputados – Analista Legislativo, de 15 de outubro de 2026",
    url: "https://cdn.cebraspe.org.br/concursos/cd_26_analista/arquivos/3FBDBB5294547B38537683E819608B5FB8DB0366C22D40681F2B19FC69A8A652.pdf",
  },
  {
    title: "Arquivos 2025/2026 — Portal da Câmara dos Deputados",
    url: "https://www2.camara.leg.br/transparencia/recursos-humanos/concursos/arquivos-2025",
  },
];

/** Invented, for two notices of one organizer in English. */
const COUNTY_DOCUMENTS = [
  {
    text: "MARLOW COUNTY CIVIL SERVICE\nEXAMINATION ANNOUNCEMENT No. 27-014\nFIREFIGHTER\nApplications open January 11, 2027. The written test has 100 multiple-choice questions and lasts 2 hours and 30 minutes.",
    title: "Examination Announcement No. 27-014 — Firefighter",
  },
  {
    text: "MARLOW COUNTY CIVIL SERVICE\nEXAMINATION ANNOUNCEMENT No. 27-015\nDISPATCHER\nApplications open January 11, 2027. The written test has 80 multiple-choice questions, followed by a typing test.",
    title: "Examination Announcement No. 27-015 — Dispatcher",
  },
  {
    text: "MARLOW COUNTY CIVIL SERVICE\nANNOUNCEMENT No. 27-019\nAmendment to Announcement No. 27-015. Section 4 now reads: the typing test lasts 5 minutes.",
    title: "Announcement No. 27-019 — Amendment to Announcement No. 27-015",
  },
  {
    text: "Marlow County 2027 examinations\nOpen now: Firefighter (No. 27-014), Dispatcher (No. 27-015). How to apply, test centers and accommodations.",
    title: "Marlow County 2027 examinations",
  },
];

export const TEST_CASES: TestCase<NoticeDocumentsExpected, NoticeDocumentsEvalInput>[] = [
  {
    expected: { notice: [1, 3], others: [2, 4, 7] },
    id: "pt-bcb-2026-no-role",
    origin: "production",
    userInput: {
      documents: BCB_2026_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil",
      language: "pt",
      role: null,
    },
  },
  {
    /** The other job's notice comes first. */
    expected: { notice: [2, 4], others: [1, 3, 6] },
    id: "pt-bcb-2026-second-notice",
    userInput: {
      documents: BCB_2026_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil",
      language: "pt",
      role: "Técnico",
    },
  },
  {
    expected: { notice: [1], others: [] },
    id: "pt-camara-2026-amendments",
    origin: "production",
    userInput: {
      documents: CAMARA_2026_DOCUMENTS,
      exam: "Concurso Público da Câmara dos Deputados",
      language: "pt",
      role: null,
    },
  },
  {
    /** One notice for many jobs, with an annex for a block of them. */
    expected: { notice: [1], others: [] },
    id: "pt-cnu-2025-block-annex",
    userInput: {
      documents: CNU_2025_DOCUMENTS,
      exam: "Concurso Público Nacional Unificado",
      language: "pt",
      role: "Auditor-Fiscal do Trabalho",
    },
  },
  {
    expected: { notice: [1], others: [2, 3] },
    id: "en-two-announcements",
    userInput: {
      documents: COUNTY_DOCUMENTS,
      exam: "Marlow County civil service exam",
      language: "en",
      role: "Firefighter",
    },
  },
  {
    /** A specification for each discipline of one exam. */
    expected: { others: [] },
    id: "en-fe-disciplines",
    userInput: { documents: FE_DOCUMENTS, exam: "FE Exam", language: "en", role: null },
  },
];
