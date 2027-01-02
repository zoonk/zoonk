import { type TestCase } from "@/lib/types";
import {
  BCB_2026_AUDITOR_DOCUMENTS,
  FE_DOCUMENTS,
  SAT_DOCUMENTS,
} from "../extract-exam-blueprint/test-cases";
import { type DomainSharesEvalInput, type ShareSubject } from "./generate";
import { FE_READING, SAT_HEADINGS_READING, SAT_SUBJECTS_READING } from "./stored-readings";
import { type DomainSharesExpected } from "./task";

type DomainSharesCase = TestCase<DomainSharesExpected, DomainSharesEvalInput>;

/** Each heading with its stated range: the midpoint is its weight. */
type Range = [heading: string, min: number, max: number];

const FE_CIVIL: Range[] = [
  ["Mathematics and Statistics", 8, 12],
  ["Ethics and Professional Practice", 4, 6],
  ["Engineering Economics", 5, 8],
  ["Statics", 8, 12],
  ["Dynamics", 4, 6],
  ["Mechanics of Materials", 7, 11],
  ["Materials", 5, 8],
  ["Fluid Mechanics", 6, 9],
  ["Surveying", 6, 9],
  ["Water Resources and Environmental Engineering", 10, 15],
  ["Structural Engineering", 10, 15],
  ["Geotechnical Engineering", 10, 15],
  ["Transportation Engineering", 9, 14],
  ["Construction Engineering", 8, 12],
];

const FE_MECHANICAL: Range[] = [
  ["Mathematics", 6, 9],
  ["Probability and Statistics", 4, 6],
  ["Ethics and Professional Practice", 4, 6],
  ["Engineering Economics", 4, 6],
  ["Electricity and Magnetism", 5, 8],
  ["Statics", 9, 14],
  ["Dynamics, Kinematics, and Vibrations", 10, 15],
  ["Mechanics of Materials", 9, 14],
  ["Material Properties and Processing", 7, 11],
  ["Fluid Mechanics", 10, 15],
  ["Thermodynamics", 10, 15],
  ["Heat Transfer", 7, 11],
  ["Measurements, Instrumentation, and Controls", 5, 8],
  ["Mechanical Design and Analysis", 10, 15],
];

const FE_ELECTRICAL: Range[] = [
  ["Mathematics", 11, 17],
  ["Probability and Statistics", 4, 6],
  ["Ethics and Professional Practice", 4, 6],
  ["Engineering Economics", 5, 8],
  ["Properties of Electrical Materials", 4, 6],
  ["Circuit Analysis (DC and AC Steady State)", 11, 17],
  ["Linear Systems", 5, 8],
  ["Signal Processing", 5, 8],
  ["Electronics", 7, 11],
  ["Power Systems", 8, 12],
  ["Electromagnetics", 4, 6],
  ["Control Systems", 6, 9],
  ["Communications", 5, 8],
  ["Computer Networks", 4, 6],
  ["Digital Systems", 8, 12],
  ["Computer Systems", 5, 8],
  ["Software Engineering", 4, 6],
];

const FE_CHEMICAL: Range[] = [
  ["Mathematics", 6, 9],
  ["Probability and Statistics", 4, 6],
  ["Engineering Sciences", 4, 6],
  ["Materials Science", 4, 6],
  ["Chemistry and Biology", 7, 11],
  ["Fluid Mechanics/Dynamics", 8, 12],
  ["Thermodynamics", 8, 12],
  ["Material/Energy Balances", 10, 15],
  ["Heat Transfer", 8, 12],
  ["Mass Transfer and Separation", 8, 12],
  ["Solids Handling", 3, 5],
  ["Chemical Reaction Engineering", 7, 11],
  ["Economics", 4, 6],
  ["Process Design", 7, 11],
  ["Process Control", 4, 6],
  ["Safety, Health, and Environment", 5, 8],
  ["Ethics and Professional Practice", 3, 5],
];

const FE_OTHER: Range[] = [
  ["Mathematics", 8, 12],
  ["Probability and Statistics", 6, 9],
  ["Chemistry", 5, 8],
  ["Instrumentation and Controls", 4, 6],
  ["Engineering Ethics and Societal Impacts", 5, 8],
  ["Safety, Health, and Environment", 6, 9],
  ["Engineering Economics", 6, 9],
  ["Statics", 9, 14],
  ["Dynamics", 9, 14],
  ["Strength of Materials", 9, 14],
  ["Materials", 6, 9],
  ["Fluid Mechanics", 12, 18],
  ["Basic Electrical Engineering", 6, 9],
  ["Thermodynamics and Heat Transfer", 9, 14],
];

const FE_DISCIPLINES: [name: string, ranges: Range[]][] = [
  ["Civil", FE_CIVIL],
  ["Mechanical", FE_MECHANICAL],
  ["Electrical and Computer", FE_ELECTRICAL],
  ["Chemical", FE_CHEMICAL],
  ["Other Disciplines", FE_OTHER],
];

function toWeights(ranges: readonly Range[]): Record<string, number> {
  return Object.fromEntries(ranges.map(([heading, min, max]) => [heading, (min + max) / 2]));
}

function toSubject({
  name,
  questions,
  weights,
}: {
  name: string;
  questions: number | null;
  weights: Record<string, number>;
}): ShareSubject {
  return { headings: Object.keys(weights), name, questions };
}

/** College Board's "≈" shares of each section's questions. */
const SAT_SHARES = {
  Math: {
    "Advanced Math": 35,
    Algebra: 35,
    "Geometry and Trigonometry": 15,
    "Problem-Solving and Data Analysis": 15,
  },
  "Reading and Writing": {
    "Craft and Structure": 28,
    "Expression of Ideas": 20,
    "Information and Ideas": 26,
    "Standard English Conventions": 26,
  },
};

/** An invented notice: one test splits its points by heading, the other names headings without shares. */
const SPLIT_POINTS_NOTICE = `TRIBUNAL DE CONTAS DO ESTADO DE SERRA AZUL
EDITAL Nº 2/2027 – CONCURSO PÚBLICO PARA AUDITOR DE CONTROLE EXTERNO

7 DA PROVA OBJETIVA
7.1 A prova objetiva terá duas partes: Conhecimentos Básicos, com 40 questões, e Conhecimentos Específicos, com 60 questões.
7.2 Os pontos de Conhecimentos Específicos serão distribuídos da seguinte forma: Auditoria Governamental, 40% dos pontos; Contabilidade Pública, 35% dos pontos; Direito Administrativo, 25% dos pontos.

ANEXO I – CONTEÚDO PROGRAMÁTICO
CONHECIMENTOS BÁSICOS
Língua Portuguesa: 1 Compreensão de textos. 2 Ortografia.
Raciocínio Lógico: 1 Proposições. 2 Conectivos.
CONHECIMENTOS ESPECÍFICOS
Auditoria Governamental: 1 Normas de auditoria. 2 Planejamento.
Contabilidade Pública: 1 Orçamento. 2 Receita e despesa públicas.
Direito Administrativo: 1 Atos administrativos. 2 Licitações.`;

const SPLIT_POINTS_SHARES = {
  "Conhecimentos Básicos": null,
  "Conhecimentos Específicos": {
    "Auditoria Governamental": 40,
    "Contabilidade Pública": 35,
    "Direito Administrativo": 25,
  },
};

const EXANI_DOCUMENTS = [
  {
    title: "Nivel Superior EXANI II - Ceneval",
    url: "https://ceneval.edu.mx/examenes-ingreso-exani_ii/",
  },
  {
    title: "Temario de las áreas transversales EXANI-II",
    url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/Temario-de-las-areas-transversales-EXANI-II-1.pdf",
  },
  {
    title: "Guía para el sustentante EXANI-II",
    url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/EXANI-II_Guia-para-el-sustentante_2023_Universidad-Veracruzana_V2.pdf",
  },
  { title: "guias ceneval - Ceneval", url: "https://ceneval.edu.mx/instituciones-guias_ceneval/" },
  {
    title: "Módulo de conocimientos disciplinares generales de Ciencias experimentales EXANI-II",
    url: "https://ceneval.edu.mx/wp-content/uploads/2023/03/17_Modulos-especificos-del-EXANI-II_Ciencias_experimentales.pdf",
  },
  { title: "EXANI-instituciones - Ceneval", url: "https://ceneval.edu.mx/instituciones-exani/" },
];

/**
 * The guide's merged-cell tables print each subárea's count on its first tema's row. English and
 * the sciences aren't expected: the reading renamed the English headings, and the sciences PDF's text
 * prints its counts apart from their names, so the check can keep neither whatever a model reads.
 */
const EXANI_SHARES = {
  "Pensamiento matemático": { "Comprensión de lo matemático": 18, Matematización: 12 },
  "Redacción indirecta": null,
};

/** Item 10.2's tables, whose column says points. Two profiles have a "Finanças" of their own. */
const BCB_SHARES = {
  "Inteligência de Dados": {
    "Análise, inteligência de negócios e visualização de dados": 6,
    "Aprendizado de máquina, ciência de dados e inteligência artificial": 8,
    "Engenharia, integração e processamento de dados": 8,
    "Fundamentos, arquitetura, modelagem e bancos de dados": 10,
    "Inteligência de decisão, setor público e contexto institucional": 6,
    "Probabilidade, estatística, econometria e inferência": 10,
    "Programação e engenharia de software aplicada a dados": 6,
    "Qualidade, governança, privacidade, segurança, ética e IA responsável": 6,
  },
  "Política Econômica": {
    "Estatística e Econometria": 20,
    Finanças: 10,
    Macroeconomia: 20,
    Microeconomia: 10,
  },
  Supervisão: {
    "Contabilidade de Instituições Financeiras": 12,
    "Direito Administrativo, Comercial, Empresarial e Penal": 20,
    Finanças: 16,
    "Supervisão do Sistema Financeiro Nacional e do Sistema de Pagamentos Brasileiro": 12,
  },
};

export const TEST_CASES: DomainSharesCase[] = [
  {
    expected: EXANI_SHARES,
    id: "es-exani-ii-merged-cells",
    origin: "production",
    userInput: {
      documents: EXANI_DOCUMENTS,
      exam: "EXANI-II",
      language: "es",
      subjects: [
        {
          headings: [
            "Subárea: Estudio - Comunicativa",
            "En las dos subáreas de estudio y participación social - Gramatical y semántica",
            "Ortográfica",
          ],
          name: "Redacción indirecta",
          questions: 30,
        },
        toSubject({
          name: "Pensamiento matemático",
          questions: 30,
          weights: EXANI_SHARES["Pensamiento matemático"],
        }),
        {
          headings: ["Comprensión lectora en inglés", "Redacción indirecta del inglés"],
          name: "Inglés como lengua extranjera",
          questions: 30,
        },
        {
          headings: ["Química", "Física", "Biología"],
          name: "Ciencias experimentales",
          questions: null,
        },
      ],
    },
  },
  {
    expected: SAT_SHARES,
    id: "sat-content-domains",
    origin: "production",
    userInput: {
      documents: SAT_DOCUMENTS,
      exam: "SAT",
      language: "en",
      reading: SAT_HEADINGS_READING,
    },
  },
  {
    expected: SAT_SHARES,
    id: "sat-domains-as-subjects",
    origin: "production",
    userInput: {
      documents: SAT_DOCUMENTS,
      exam: "SAT",
      language: "en",
      reading: SAT_SUBJECTS_READING,
    },
  },
  {
    expected: Object.fromEntries(FE_DISCIPLINES.map(([name, ranges]) => [name, toWeights(ranges)])),
    id: "fe-knowledge-areas",
    origin: "production",
    userInput: {
      documents: FE_DOCUMENTS,
      exam: "FE Exam",
      language: "en",
      subjects: FE_DISCIPLINES.map(([name, ranges]) =>
        toSubject({ name, questions: 110, weights: toWeights(ranges) }),
      ),
    },
  },
  {
    expected: { Mechanical: toWeights(FE_MECHANICAL) },
    id: "fe-stored-reading",
    origin: "production",
    userInput: { documents: FE_DOCUMENTS, exam: "FE Exam", language: "en", reading: FE_READING },
  },
  {
    expected: BCB_SHARES,
    id: "pt-bcb-2026-profiles",
    origin: "production",
    userInput: {
      documents: BCB_2026_AUDITOR_DOCUMENTS,
      exam: "Concurso do Banco Central do Brasil, Auditor",
      language: "pt",
      subjects: Object.entries(BCB_SHARES).map(([name, weights]) =>
        toSubject({ name, questions: 60, weights }),
      ),
    },
  },
  {
    expected: SPLIT_POINTS_SHARES,
    id: "pt-points-split-one-test",
    userInput: {
      documents: [{ text: SPLIT_POINTS_NOTICE, title: "Edital nº 2/2027 – TCE Serra Azul" }],
      exam: "Concurso TCE Serra Azul, Auditor de Controle Externo",
      language: "pt",
      subjects: [
        {
          headings: ["Língua Portuguesa", "Raciocínio Lógico"],
          name: "Conhecimentos Básicos",
          questions: 40,
        },
        toSubject({
          name: "Conhecimentos Específicos",
          questions: 60,
          weights: SPLIT_POINTS_SHARES["Conhecimentos Específicos"],
        }),
      ],
    },
  },
];
