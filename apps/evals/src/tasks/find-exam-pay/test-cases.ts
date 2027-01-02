import { type TestCase } from "@/lib/types";
import { CGU_2026_NOTICE, OAB_48_NOTICE } from "../extract-exam-blueprint/test-cases";
import {
  BCB_2026_AUDITOR_NOTICE,
  RECEITA_2026_NOTICE,
  TJPB_2026_NOTICE,
} from "../find-exam-roles/test-cases";
import { type ExamPayEvalInput } from "./generate";
import { type ExamPayExpected } from "./task";

type ExamPayCase = TestCase<ExamPayExpected, ExamPayEvalInput>;

export const TEST_CASES: ExamPayCase[] = [
  {
    /** The pay table names the jobs in full, and the tests and syllabus without "da Receita Federal". */
    expected: ["12735.99 BRL month", "22921.71 BRL month"],
    id: "pt-receita-2026-two-jobs",
    userInput: {
      documents: [RECEITA_2026_NOTICE],
      exam: "Concurso Público da Receita Federal do Brasil",
      jobs: ["Analista-Tributário", "Auditor-Fiscal"],
      language: "pt",
    },
  },
  {
    /** A base, a fixed bonus on top of it, and a ceiling with other advantages: no total for who starts. */
    expected: [null, null, null],
    id: "pt-pcba-2026-base-and-bonus",
    userInput: {
      documents: [
        {
          title: "Edital de Abertura de Inscrições SAEB nº 02/2026 – Polícia Civil da Bahia",
          url: "https://arquivos.qconcursos.com/regulamento/arquivo/85732/pc-ba-2026-edital.pdf",
        },
      ],
      exam: "Concurso da Polícia Civil da Bahia (PC-BA)",
      jobs: ["Delegado de Polícia Civil", "Escrivão de Polícia Civil", "Investigador"],
      language: "pt",
    },
  },
  {
    /** One table, where a job's pay comes with a meal allowance and another's with productivity on top. */
    expected: ["5844.3 BRL month", null, "7560.32 BRL month", "7560.32 BRL month"],
    id: "pt-vitoria-2026-parts-in-a-cell",
    userInput: {
      documents: [
        {
          title: "Edital nº 02/2026 – Prefeitura Municipal de Vitória",
          url: "https://cdn.direcaoconcursos.com.br/uploads/2026/04/Diario_Oficial_PMV_16_04_2026-22-45.pdf",
        },
      ],
      exam: "Concurso da Prefeitura de Vitória",
      jobs: [
        "Analista em Gestão Pública",
        "Analista em Tecnologia da Informação",
        "Arquiteto",
        "Engenheiro",
      ],
      language: "pt",
    },
  },
  {
    /** The same pay for every specialty of the job, with allowances in a footnote. */
    expected: ["7526.14 BRL month"],
    id: "pt-tjpb-2026-allowances-apart",
    userInput: {
      documents: [TJPB_2026_NOTICE],
      exam: "Concurso do Tribunal de Justiça da Paraíba (TJPB)",
      jobs: ["Analista Judiciário"],
      language: "pt",
    },
  },
  {
    /** The base and the total that holds its bonus differ by weekly hours and by place, which the job doesn't say. */
    expected: [null],
    id: "pt-salvador-2026-depends-on-hours",
    userInput: {
      documents: [
        {
          title: "Edital nº 01/2026 – Prefeitura Municipal do Salvador (2ª retificação)",
          url: "https://conhecimento.fgv.br/sites/default/files/concursos/edital-preliminar-pref-salvador-prof-e-coordenador-academico-01.2026-09.07-ret2.pdf",
        },
      ],
      exam: "Concurso da Prefeitura de Salvador",
      jobs: ["Professor Municipal I"],
      language: "pt",
    },
  },
  {
    expected: ["20000 BRL month"],
    id: "pt-cgu-2026-subsidy",
    userInput: {
      documents: [CGU_2026_NOTICE],
      exam: "Concurso CGU",
      jobs: ["Auditor Federal de Finanças e Controle"],
      language: "pt",
    },
  },
  {
    expected: ["20000 BRL month"],
    id: "pt-bcb-2026-sentence",
    userInput: {
      documents: [BCB_2026_AUDITOR_NOTICE],
      exam: "Concurso do Banco Central do Brasil",
      jobs: ["Auditor"],
      language: "pt",
    },
  },
  {
    /** A license, whose notice talks about fees and a low family income. */
    expected: [null],
    id: "pt-oab-48-no-job",
    userInput: {
      documents: [OAB_48_NOTICE],
      exam: "OAB Exame de Ordem Unificado, 1ª fase",
      jobs: ["1ª fase"],
      language: "pt",
    },
  },
  {
    expected: [null],
    id: "en-cdcr-sergeant-range",
    userInput: {
      documents: [
        {
          title: "Correctional Sergeant – Multi-Departmental Promotional Examination 3CE04",
          url: "https://calcareers.ca.gov/JOBSGEN/3CE04.PDF",
        },
      ],
      exam: "CDCR Correctional Sergeant Exam",
      jobs: ["Correctional Sergeant"],
      language: "en",
    },
  },
  {
    /** What it pays after five years is in the same paragraph. */
    expected: ["40480 USD year"],
    id: "en-nyc-school-safety-agent-increments",
    userInput: {
      documents: [
        {
          title: "Notice of Examination: School Safety Agent, Exam No. 7324",
          url: "https://www.nyc.gov/assets/dcas/downloads/pdf/noes/20277324000.pdf",
        },
      ],
      exam: "NYC School Safety Agent Exam",
      jobs: ["School Safety Agent"],
      language: "en",
    },
  },
  {
    expected: ["44.91 USD hour"],
    id: "en-nyc-electricians-helper-hourly",
    userInput: {
      documents: [
        {
          title: "Notice of Examination: Electrician's Helper, Exam No. 7028",
          url: "https://www.nyc.gov/assets/dcas/downloads/pdf/noes/20277028000.pdf",
        },
      ],
      exam: "NYC Electrician's Helper Exam",
      jobs: ["Electrician's Helper"],
      language: "en",
    },
  },
];
