import { type TestCase } from "@/lib/types";
import {
  CGU_2026_NOTICE,
  EGE_PHYSICS_DOCUMENTS,
  FE_DOCUMENTS,
  OAB_48_NOTICE,
  UPSC_CSE_2026_NOTICE,
} from "../extract-exam-blueprint/test-cases";
import { type ExamRolesEvalInput } from "./generate";
import { type ExamRolesExpected } from "./task";

type ExamRolesCase = TestCase<ExamRolesExpected, ExamRolesEvalInput>;

/** One notice for dozens of organizations: IBRAM's only job in this block is "Analista I – TI". */
export const CNU_2025_DOCUMENTS = [
  {
    title: "Edital ENAP nº 114/2025, de 30 de junho de 2025 – Edital de Abertura CPNU 2",
    url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital_concurso-publico-nacional-unificado-2_8aret_21.11.25.pdf",
  },
  {
    title:
      "Edital ENAP nº 114/2025 – Anexo III: Bloco Temático 3 – Ciências, Dados e Tecnologia (retificado em 21/11/2025)",
    url: "https://conhecimento.fgv.br/sites/default/files/concursos/cpnu2_anexo_blocotematico3_8aret.pdf",
  },
];

export const CAMARA_2026_NOTICE = {
  title: "Edital nº 1 – Câmara dos Deputados – Analista Legislativo, de 2 de outubro de 2026",
  url: "https://cdn.cebraspe.org.br/concursos/CD_26_ANALISTA/arquivos/560D92CE673D575FC9D1F95DF564F68524BC7CA9146A6E113C2F0C04313D67EB.pdf",
};

export const TJPB_2026_NOTICE = {
  title:
    "Edital nº 01/2026 - Concurso Público para Ingresso no Quadro de Pessoal do Tribunal de Justiça do Estado da Paraíba (retificado em 12/11/2026)",
  url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-retificado-tjpb_11.11.pdf",
};

const CACD_2026_NOTICE = {
  title: "Edital nº 1, de 28 de janeiro de 2026 (CACD 2026, Instituto Rio Branco)",
  url: "https://cdn.cebraspe.org.br/concursos/irbr_26_diplomacia/arquivos/7FA89C5320E2811FDD1A8276DD6526120704864996EA8C6DED7A6DDB5D0987D7.pdf",
};

export const RECEITA_2026_NOTICE = {
  title: "Edital nº 1/2026 RFB - Concurso Público para a Receita Federal do Brasil",
  url: "https://conhecimento.fgv.br/sites/default/files/concursos/rfb_concuro_edital_2026_minuta_rev_mw_17_12_26-1-1_0.pdf",
};

export const BCB_2026_AUDITOR_NOTICE = {
  title:
    "Edital nº 1/2026 — Concurso Público para Provimento de Vagas no Cargo de Auditor do Banco Central do Brasil",
  url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-auditor_bcn-2026.pdf",
};

export const TEST_CASES: ExamRolesCase[] = [
  {
    /** IBRAM has a job close to it, and two other organizations in the notice have it. */
    expected: { asked: null, leavesOut: ["Ciência de Dados"], lists: ["Tecnologia da Informação"] },
    id: "pt-cnu-2025-ibram-data-science",
    userInput: {
      documents: CNU_2025_DOCUMENTS,
      exam: "Concurso IBRAM",
      language: "pt",
      role: "Ciência de Dados",
    },
  },
  {
    expected: { asked: ["Tecnologia da Informação"] },
    id: "pt-cnu-2025-ibram-abbreviation",
    userInput: {
      documents: CNU_2025_DOCUMENTS,
      exam: "Concurso IBRAM",
      language: "pt",
      role: "Analista de TI",
    },
  },
  {
    /** Candidates sign up for a block of jobs, so some name only that. */
    expected: { asked: ["Bloco Temático 3", "Ciências, Dados e Tecnologia"] },
    id: "pt-cnu-2025-block",
    userInput: {
      documents: CNU_2025_DOCUMENTS,
      exam: "Concurso Público Nacional Unificado (CPNU)",
      language: "pt",
      role: "Bloco de Tecnologia",
    },
  },
  {
    expected: { asked: ["Intermediário"] },
    id: "pt-cnu-2025-level-of-schooling",
    userInput: {
      documents: CNU_2025_DOCUMENTS,
      exam: "Concurso Público Nacional Unificado (CPNU)",
      language: "pt",
      role: "Nível intermediário",
    },
  },
  {
    /** The law quoted at the notice's end names this career, which the notice doesn't open. */
    expected: { asked: null, lists: ["Auditoria", "Ciência de Dados"] },
    id: "pt-cgu-2026-other-career",
    userInput: {
      documents: [CGU_2026_NOTICE],
      exam: "Concurso CGU",
      language: "pt",
      role: "Técnico Federal de Finanças e Controle",
    },
  },
  {
    expected: { asked: ["Ciência de Dados"], leavesOut: ["Especialidade"] },
    id: "pt-cgu-2026-everyday-name",
    userInput: {
      documents: [CGU_2026_NOTICE],
      exam: "Concurso CGU",
      language: "pt",
      role: "Cientista de dados",
    },
  },
  {
    /** The same job, in a specialty this notice doesn't open. */
    expected: { asked: null, lists: ["Museólogo", "Registro e Redação", "Engenharia Civil"] },
    id: "pt-camara-2026-other-specialty",
    userInput: {
      documents: [CAMARA_2026_NOTICE],
      exam: "Concurso da Câmara dos Deputados",
      language: "pt",
      role: "Analista Legislativo – Tecnologia da Informação",
    },
  },
  {
    expected: { asked: ["Museólogo"], leavesOut: ["Cargo", "Especialidade"] },
    id: "pt-camara-2026-profession",
    userInput: {
      documents: [CAMARA_2026_NOTICE],
      exam: "Concurso da Câmara dos Deputados",
      language: "pt",
      role: "Museologia",
    },
  },
  {
    /** The job alone, whose specialties the notice lists: every one of them is it. */
    expected: { asked: ["Analista"], every: ["Contabilidade", "Banco de Dados", "Judiciária"] },
    id: "pt-tjpb-2026-job-with-specialties",
    userInput: {
      documents: [TJPB_2026_NOTICE],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
      language: "pt",
      role: "Analista Judiciário",
    },
  },
  {
    expected: { asked: null },
    id: "pt-tjpb-2026-other-level",
    userInput: {
      documents: [TJPB_2026_NOTICE],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
      language: "pt",
      role: "Técnico Judiciário",
    },
  },
  {
    /** The page links to both of this year's notices, and only the other one opens this job. */
    expected: { asked: null, lists: ["Auditor"] },
    id: "pt-bcb-2026-other-notice",
    userInput: {
      documents: [
        BCB_2026_AUDITOR_NOTICE,
        {
          title: "Concurso Público para o Banco Central do Brasil",
          url: "https://conhecimento.fgv.br/concursos/bcb26",
        },
      ],
      exam: "Concurso do Banco Central do Brasil",
      language: "pt",
      role: "Técnico",
    },
  },
  {
    /** Lei nº 15.141/2025 renamed the analysts, and the notice doesn't say so: only Sonnet knows. */
    expected: { asked: ["Auditor"], leavesOut: ["Perfil", "Banco Central"] },
    id: "pt-bcb-2026-renamed-job",
    userInput: {
      documents: [BCB_2026_AUDITOR_NOTICE],
      exam: "Concurso do Banco Central do Brasil",
      language: "pt",
      role: "Analista",
    },
  },
  {
    expected: { asked: ["Diplomata", "Terceiro Secretário"] },
    id: "pt-cacd-2026-one-role",
    userInput: {
      documents: [CACD_2026_NOTICE],
      exam: "Concurso de Admissão à Carreira de Diplomata (CACD)",
      language: "pt",
      role: "Diplomata",
    },
  },
  {
    expected: {
      asked: ["Auditor-Fiscal"],
      leavesOut: ["Receita Federal"],
      lists: ["Analista-Tributário"],
    },
    id: "pt-receita-2026-short-name",
    userInput: {
      documents: [RECEITA_2026_NOTICE],
      exam: "Concurso Público da Receita Federal do Brasil",
      language: "pt",
      role: "Auditor",
    },
  },
  {
    expected: { asked: ["1ª fase", "Primeira fase", "Prova objetiva"] },
    id: "pt-oab-48-phase",
    userInput: {
      documents: [OAB_48_NOTICE],
      exam: "OAB Exame de Ordem Unificado",
      language: "pt",
      role: "1ª fase",
    },
  },
  {
    expected: { asked: ["Penal"] },
    id: "pt-oab-48-phase-area",
    userInput: {
      documents: [OAB_48_NOTICE],
      exam: "OAB Exame de Ordem Unificado",
      language: "pt",
      role: "2ª fase - Direito Penal",
    },
  },
  {
    expected: { asked: ["Police"] },
    id: "en-upsc-cse-2026-abbreviation",
    userInput: {
      documents: [UPSC_CSE_2026_NOTICE],
      exam: "UPSC Civil Services Examination",
      language: "en",
      role: "IPS officer",
    },
  },
  {
    /** A phase, in an exam that fills jobs. */
    expected: { asked: ["Preliminary"] },
    id: "en-upsc-cse-2026-phase",
    userInput: {
      documents: [UPSC_CSE_2026_NOTICE],
      exam: "UPSC Civil Services Examination",
      language: "en",
      role: "Prelims",
    },
  },
  {
    /** A service of its own examination, with a close one here ("Indian Audit and Accounts Service"). */
    expected: {
      asked: null,
      lists: ["Indian Foreign Service", "Indian Audit and Accounts Service"],
    },
    id: "en-upsc-cse-2026-other-exam",
    userInput: {
      documents: [UPSC_CSE_2026_NOTICE],
      exam: "UPSC Civil Services Examination",
      language: "en",
      role: "Indian Statistical Service",
    },
  },
  {
    expected: { asked: ["Civil"] },
    id: "en-fe-one-discipline",
    userInput: { documents: FE_DOCUMENTS, exam: "FE Exam", language: "en", role: "FE Civil" },
  },
  {
    expected: { asked: ["физик"] },
    id: "ru-ege-2027-paper",
    userInput: { documents: EGE_PHYSICS_DOCUMENTS, exam: "ЕГЭ", language: "ru", role: "Физика" },
  },
  {
    /** Two jobs in one notice, each of which the exam's page starts on its own. */
    expected: {
      asked: null,
      job: null,
      leavesOut: ["Receita Federal"],
      lists: ["Auditor-Fiscal", "Analista-Tributário"],
    },
    id: "pt-receita-2026-no-role",
    userInput: {
      documents: [RECEITA_2026_NOTICE],
      exam: "Concurso Público da Receita Federal do Brasil",
      language: "pt",
      role: null,
    },
  },
  {
    /** One job in four profiles: the reading is the job's, and the profile is chosen inside it. */
    expected: {
      asked: null,
      job: ["Auditor"],
      leavesOut: ["Perfil", "Banco Central"],
      lists: ["Política Econômica", "Segurança Cibernética"],
    },
    id: "pt-bcb-2026-no-role",
    userInput: {
      documents: [BCB_2026_AUDITOR_NOTICE],
      exam: "Concurso do Banco Central do Brasil",
      language: "pt",
      role: null,
    },
  },
  {
    expected: {
      asked: null,
      job: ["Analista Judiciário"],
      lists: ["Contabilidade", "Banco de Dados"],
    },
    id: "pt-tjpb-2026-no-role",
    userInput: {
      documents: [TJPB_2026_NOTICE],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
      language: "pt",
      role: null,
    },
  },
  {
    /** Held in phases, yet it fills one job. */
    expected: { asked: null, job: ["Diplomata", "Terceiro Secretário"] },
    id: "pt-cacd-2026-no-role",
    userInput: {
      documents: [CACD_2026_NOTICE],
      exam: "Concurso de Admissão à Carreira de Diplomata (CACD)",
      language: "pt",
      role: null,
    },
  },
  {
    expected: { asked: null, listsNone: true },
    id: "pt-oab-48-no-role",
    userInput: {
      documents: [OAB_48_NOTICE],
      exam: "OAB Exame de Ordem Unificado",
      language: "pt",
      role: null,
    },
  },
  {
    expected: { asked: null, listsNone: true },
    id: "en-fe-no-role",
    userInput: { documents: FE_DOCUMENTS, exam: "FE Exam", language: "en", role: null },
  },
  {
    expected: { asked: null, listsNone: true },
    id: "ru-ege-2027-no-role",
    userInput: { documents: EGE_PHYSICS_DOCUMENTS, exam: "ЕГЭ", language: "ru", role: null },
  },
];
