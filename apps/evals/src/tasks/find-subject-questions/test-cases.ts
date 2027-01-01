import { type TestCase } from "@/lib/types";
import { type FindSubjectQuestionsParams } from "@zoonk/ai/tasks/research/find-subject-questions";
import { type FindSubjectQuestionsExpected } from "./task";

type FindSubjectQuestionsCase = TestCase<FindSubjectQuestionsExpected, FindSubjectQuestionsParams>;

const TODAY = "2026-10-06";

export const OAB_SUBJECTS = [
  "Direito Administrativo",
  "Direito Civil",
  "Direito Processual Civil",
  "Direito Constitucional",
  "Direito do Trabalho",
  "Direito Processual do Trabalho",
  "Direito Empresarial",
  "Direito Penal",
  "Direito Processual Penal",
  "Direito Tributário e Processual Tributário",
  "Direitos Humanos",
  "Direito do Consumidor",
  "Direito da Criança e do Adolescente",
  "Direito Ambiental",
  "Direito Internacional",
  "Filosofia do Direito",
  "Direito Financeiro",
  "Direito Previdenciário",
  "Direito Eleitoral",
  "Estatuto da Advocacia e da OAB, Regulamento Geral e Código de Ética e Disciplina da OAB",
];

export const TEST_CASES: FindSubjectQuestionsCase[] = [
  {
    expected: { counts: { 20: 8 }, status: "found" },
    id: "pt-oab-1a-fase",
    userInput: {
      board: "FGV",
      exam: "OAB Exame de Ordem Unificado, 1ª fase",
      subjects: OAB_SUBJECTS,
      today: TODAY,
      total: 80,
    },
  },
  {
    expected: { counts: {}, status: "found" },
    id: "pt-oab-1a-fase-without-ethics",
    userInput: {
      board: "FGV",
      exam: "OAB Exame de Ordem Unificado, 1ª fase",
      subjects: OAB_SUBJECTS.slice(0, -1),
      today: TODAY,
      total: 80,
    },
  },
  {
    expected: { counts: {}, status: "unknown" },
    id: "pt-cgu-2026-new-board-and-syllabus",
    userInput: {
      board: "Cebraspe",
      exam: "CGU, Auditor Federal de Finanças e Controle",
      subjects: [
        "Estado, Democracia, Direitos e Ciência Política",
        "Sociedade Brasileira, Desigualdades, Diversidade e Desenvolvimento",
        "Ética Pública e Responsabilidade Profissional",
        "Administração Pública e Fundamentos de Políticas Públicas",
        "Fundamentos de Governança, Riscos e Integridade Pública e Privada",
        "Fundamentos de Transparência, Ouvidoria e Participação Social",
        "Fundamentos de Direito Público Aplicado, Controle e Responsabilização",
        "Fundamentos de Evidências, Dados e Inteligência Artificial",
        "Fundamentos de Auditoria Governamental e Atuação Integrada da CGU",
        "Auditoria Governamental: Avaliação, Consultoria e Apuração",
        "Finanças Públicas, Orçamento e Contabilidade Pública",
        "Políticas Públicas e Métodos de Investigação e Avaliação",
        "Auditoria de Contratações, Transferências e Execução de Recursos",
        "Integridade, Transparência e Responsabilização Aplicadas ao Controle Público",
      ],
      today: "2026-10-30",
      total: 170,
    },
  },
  {
    expected: { counts: { 1: 25, 2: 25, 3: 25 }, status: "found" },
    id: "en-jee-main-paper-1",
    userInput: {
      board: "NTA",
      exam: "JEE Main, Paper 1 (B.E./B.Tech.)",
      subjects: ["Physics", "Chemistry", "Mathematics"],
      today: TODAY,
      total: 75,
    },
  },
  {
    expected: { counts: { 1: 45, 2: 45, 3: 90 }, status: "found" },
    id: "en-neet-ug",
    userInput: {
      board: "NTA",
      exam: "NEET (UG)",
      subjects: ["Physics", "Chemistry", "Biology (Botany and Zoology)"],
      today: TODAY,
      total: 180,
    },
  },
  {
    expected: { counts: { 1: 54, 2: 44 }, status: "found" },
    id: "en-sat",
    userInput: {
      board: "College Board",
      exam: "SAT",
      subjects: ["Reading and Writing", "Math"],
      today: TODAY,
      total: 98,
    },
  },
  {
    expected: { counts: { 1: 45, 2: 45, 3: 45, 4: 45 }, status: "found" },
    id: "pt-enem",
    userInput: {
      board: "Inep",
      exam: "Enem",
      subjects: [
        "Linguagens, Códigos e suas Tecnologias",
        "Ciências Humanas e suas Tecnologias",
        "Ciências da Natureza e suas Tecnologias",
        "Matemática e suas Tecnologias",
      ],
      today: TODAY,
      total: 180,
    },
  },
  {
    // The council publishes each edition's questions by subject with the share candidates got right
    // (17 of Contabilidade Geral in the last two). A prep site's own tally of the next edition says 19.
    expected: { counts: { 4: 2, 5: 4, 7: 17 }, status: "found" },
    id: "pt-cfc-official-results-by-subject",
    userInput: {
      board: "FGV",
      exam: "Exame de Suficiência do CFC",
      subjects: [
        "Língua Portuguesa Aplicada",
        "Matemática Financeira e Estatística",
        "Noções de Direito e Legislação Aplicada",
        "Legislação e Ética Profissional",
        "Teoria da Contabilidade",
        "Princípios de Contabilidade e Normas Brasileiras de Contabilidade",
        "Contabilidade Geral",
        "Contabilidade de Custos",
        "Contabilidade Gerencial",
        "Contabilidade Aplicada ao Setor Público",
        "Controladoria",
        "Auditoria Contábil",
        "Perícia Contábil",
      ],
      today: "2027-01-01",
      total: 50,
    },
  },
];
