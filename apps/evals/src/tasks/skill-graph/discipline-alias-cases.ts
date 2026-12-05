import { type TestCase } from "@/lib/types";
import { type LibraryCourse } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const BUDGET_TOPICS = [
  "Relacionar PPA, LDO e LOA",
  "Analisar ciclo orçamentário e créditos adicionais",
  "Classificar receitas e despesas orçamentárias",
  "Analisar execução da receita e da despesa",
];

function budgetNotice(name: string): NonNullable<SkillGraphCase["examBlueprint"]> {
  return {
    name: "Disciplinas de concurso público",
    notes: [],
    subjects: [
      { group: null, name, questions: 12, topics: BUDGET_TOPICS, weight: null },
      {
        group: null,
        name: "Direito Financeiro",
        questions: 4,
        topics: ["Competência legislativa em direito financeiro e normas gerais da Lei 4.320/1964"],
        weight: null,
      },
      {
        group: null,
        name: "Contabilidade Pública",
        questions: 4,
        topics: ["Variações patrimoniais e demonstrações contábeis aplicadas ao setor público"],
        weight: null,
      },
    ],
    topicFrequency: [],
  };
}

/** Courses other exams use that no budget heading is: a broader field and some neighbors. */
const OTHER_LIBRARY_COURSES: LibraryCourse[] = [
  {
    skills: [
      "Comparar modelos de administração pública",
      "Aplicar princípios de governança pública",
      "Analisar gestão por resultados",
      "Distinguir controle interno e externo",
    ],
    title: "Administração Pública",
  },
  {
    skills: ["Aplicar princípios da administração pública", "Analisar atos administrativos"],
    title: "Direito Administrativo",
  },
  {
    skills: ["Aplicar direitos e garantias fundamentais", "Analisar a organização dos Poderes"],
    title: "Direito Constitucional",
  },
  {
    skills: ["Interpretar textos", "Aplicar concordância verbal e nominal"],
    title: "Língua Portuguesa",
  },
];

/** The two AL-CE exams' budget courses, each with the skills its exam placed in it. */
const AFO_COURSE: LibraryCourse = {
  skills: [
    "Relacionar PPA, LDO e LOA",
    "Analisar ciclo orçamentário e créditos adicionais",
    "Classificar receitas e despesas orçamentárias",
    "Analisar execução da receita e da despesa",
    "Aplicar regras fiscais de receitas e despesas",
    "Aplicar regras fiscais de planejamento",
  ],
  title: "Administração Financeira e Orçamentária",
};

const PUBLIC_BUDGET_COURSE: LibraryCourse = {
  skills: [
    "Distinguir instrumentos constitucionais de orçamento",
    "Analisar o processo orçamentário",
    "Classificar receitas públicas",
    "Classificar despesas por categoria econômica",
    "Distinguir estágios da despesa pública",
    "Aplicar limites e controles fiscais",
  ],
  title: "Orçamento Público",
};

/** The two neighbors every budget notice here also tests, as another exam already titles them. */
const NEIGHBOR_COURSES: LibraryCourse[] = [
  {
    skills: [
      "Aplicar normas gerais da Lei 4.320/1964",
      "Distinguir competências em direito financeiro",
    ],
    title: "Direito Financeiro",
  },
  {
    skills: ["Elaborar demonstrações contábeis aplicadas ao setor público"],
    title: "Contabilidade Pública",
  },
];

const SEPARATE_DISCIPLINES = `
    - Direito Financeiro and Contabilidade Pública are different disciplines from the budget one: each keeps its own course and skills. Their relationship to budgeting does not make them aliases of it.
    - Every notice topic is taught in its own discipline's course. Areas retain the notice's exact subject names.
`;

const BUDGET_TITLES = [PUBLIC_BUDGET_COURSE.title, AFO_COURSE.title];
const ACCOUNTING_TITLES = ["Contabilidade Pública", "Contabilidade Aplicada ao Setor Público"];

/**
 * The public-budget discipline is known as Orçamento Público, Administração Financeira e
 * Orçamentária and AFO. Whichever name an earlier exam's course took, a later exam that names it
 * differently shares that course, so the listed course decides, in either direction.
 */
const BUDGET_LIBRARY_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  { listed: AFO_COURSE, notice: "Orçamento Público" },
  { listed: AFO_COURSE, notice: "AFO" },
  { listed: PUBLIC_BUDGET_COURSE, notice: "Administração Financeira e Orçamentária" },
].map(({ listed, notice }, index) => ({
  expectations: `
    - Write in Brazilian Portuguese.
    - The notice's ${notice} is the public-budget discipline, also known as Orçamento Público, Administração Financeira e Orçamentária and AFO. Another exam already teaches it in the course listed in LIBRARY_COURSES as ${listed.title}, so its course is titled exactly ${listed.title}, with no second budget course under another of its names.
    - Administração Pública is listed too, but it is a broader field: no budget skill goes in a course with that title.
    ${SEPARATE_DISCIPLINES}
  `,
  expected: {
    courses: [[listed.title], ["Direito Financeiro"], ["Contabilidade Pública"]],
    coursesByArea: {
      "Contabilidade Pública": ["Contabilidade Pública"],
      "Direito Financeiro": ["Direito Financeiro"],
      [notice]: [listed.title],
    },
    noCourses: [...BUDGET_TITLES, "AFO"].filter((title) => title !== listed.title),
  },
  id: `pt-alce-budget-library-${index + 1}`,
  userInput: {
    examBlueprint: budgetNotice(notice),
    goal: "Preparação para concurso público",
    goalKind: "exam",
    language: "pt",
    libraryCourses: [...OTHER_LIBRARY_COURSES, ...NEIGHBOR_COURSES, listed],
  },
}));

const BUDGET_UNLISTED_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations: `
      - Write in Brazilian Portuguese.
      - The notice's budget subject (also known as Orçamento Público and Administração Financeira e Orçamentária) is a discipline no listed course teaches. It gets one course with a catalog title for it, either of those two names, never the abbreviation AFO.
      - Administração Pública in LIBRARY_COURSES is not the budget discipline but a broader field, so no budget skill goes in a course with that title. The notice's Direito Financeiro and Contabilidade Pública take the listed courses of those titles.
      ${SEPARATE_DISCIPLINES}
    `,
    expected: {
      courses: [BUDGET_TITLES, ["Direito Financeiro"], ["Contabilidade Pública"]],
      coursesByArea: {
        AFO: BUDGET_TITLES,
        "Contabilidade Pública": ["Contabilidade Pública"],
        "Direito Financeiro": ["Direito Financeiro"],
      },
      noCourses: ["AFO", "Administração Pública"],
    },
    id: "pt-alce-budget-unlisted",
    userInput: {
      examBlueprint: budgetNotice("AFO"),
      goal: "Preparação para concurso público",
      goalKind: "exam",
      language: "pt",
      libraryCourses: [...OTHER_LIBRARY_COURSES, ...NEIGHBOR_COURSES],
    },
  },
  {
    expectations: `
      - Write in Brazilian Portuguese.
      - No other exam's courses are given, so each discipline gets a catalog title of its own: the budget subject Orçamento Público or Administração Financeira e Orçamentária, never the abbreviation AFO; public accounting Contabilidade Pública or Contabilidade Aplicada ao Setor Público.
      ${SEPARATE_DISCIPLINES}
    `,
    expected: {
      courses: [BUDGET_TITLES, ["Direito Financeiro"], ACCOUNTING_TITLES],
      coursesByArea: {
        AFO: BUDGET_TITLES,
        "Contabilidade Pública": ACCOUNTING_TITLES,
        "Direito Financeiro": ["Direito Financeiro"],
      },
      noCourses: ["AFO"],
    },
    id: "pt-alce-budget-first-exam",
    userInput: {
      examBlueprint: budgetNotice("AFO"),
      goal: "Preparação para concurso público",
      goalKind: "exam",
      language: "pt",
      libraryCourses: [],
    },
  },
  {
    expectations: `
      - Write in Brazilian Portuguese.
      - The exam's notice isn't known yet, only that it tests the budget discipline, here called AFO. Another exam already teaches that discipline in the course listed in LIBRARY_COURSES as Orçamento Público, so the budget course is titled exactly Orçamento Público, with no second budget course under another of its names.
      - Administração Pública is listed too, but it is a broader field: no budget skill goes in a course with that title.
    `,
    expected: {
      courses: [[PUBLIC_BUDGET_COURSE.title]],
      noCourses: [AFO_COURSE.title, "AFO", "Administração Pública"],
    },
    id: "pt-afo-exam-before-notice",
    userInput: {
      goal: "Prova de AFO (Administração Financeira e Orçamentária) para concursos",
      goalKind: "exam",
      language: "pt",
      libraryCourses: [...OTHER_LIBRARY_COURSES, PUBLIC_BUDGET_COURSE],
    },
  },
];

const ETHICS_TITLE = "Ética Profissional e Estatuto da Advocacia";

/** The OAB exam's ethics discipline, under the shorter heading another notice gives it. */
const OAB_ETHICS_CASE: TestCase<SkillGraphExpected, SkillGraphCase> = {
  expectations: `
    - Write in Brazilian Portuguese.
    - Ética Profissional, on the Estatuto da Advocacia e da OAB and the Código de Ética e Disciplina, is the same OAB discipline another exam already teaches in the course listed as ${ETHICS_TITLE}, so its course is titled exactly that, with no second ethics course.
    - Direito Constitucional stays its own discipline in the listed Direito Constitucional course; the advocate's ethics never goes there.
    - Areas retain the notice's exact subject names.
  `,
  expected: {
    courses: [[ETHICS_TITLE], ["Direito Constitucional"]],
    coursesByArea: {
      "Direito Constitucional": ["Direito Constitucional"],
      "Ética Profissional": [ETHICS_TITLE],
    },
    noCourses: ["Ética Profissional", "Ética Profissional da Advocacia"],
  },
  id: "pt-oab-ethics-library",
  userInput: {
    examBlueprint: {
      name: "Exame de Ordem Unificado, primeira fase",
      notes: [],
      subjects: [
        {
          group: null,
          name: "Ética Profissional",
          questions: 8,
          topics: [
            "Estatuto da Advocacia e da OAB (Lei 8.906/1994) e Regulamento Geral",
            "Código de Ética e Disciplina da OAB",
            "Direitos, deveres e infrações disciplinares do advogado",
          ],
          weight: null,
        },
        {
          group: null,
          name: "Direito Constitucional",
          questions: 7,
          topics: ["Direitos e garantias fundamentais", "Organização dos Poderes"],
          weight: null,
        },
      ],
      topicFrequency: [],
    },
    goal: "Exame da OAB",
    goalKind: "exam",
    language: "pt",
    libraryCourses: [
      {
        skills: [
          "Aplicar o Estatuto da Advocacia e da OAB",
          "Identificar infrações disciplinares do advogado",
          "Aplicar o Código de Ética e Disciplina da OAB",
        ],
        title: ETHICS_TITLE,
      },
      {
        skills: [
          "Aplicar direitos e garantias fundamentais",
          "Analisar o controle de constitucionalidade",
        ],
        title: "Direito Constitucional",
      },
      {
        skills: ["Aplicar regras de capacidade civil", "Analisar contratos"],
        title: "Direito Civil",
      },
      { skills: ["Analisar a teoria do crime"], title: "Direito Penal" },
    ],
  },
};

const COMPUTING_ALIAS_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  "Noções de Informática",
  "Informática",
].map((name, index) => ({
  expectations: `
    - Write in Brazilian Portuguese.
    - Noções de Informática and Informática name the same discipline in public-service notices. Its shared course is titled exactly Informática under either notice heading, with no second course under the alias.
    - The notice tests everyday computing knowledge, not computer science or programming. All computing skills belong to Informática.
    - Arquivologia is a separate discipline: archival classification and appraisal stay in its own course, even though computing also covers files and folders.
    - Areas retain the notice's exact subject names.
  `,
  expected: {
    courses: [["Informática"], ["Arquivologia"]],
    coursesByArea: { Arquivologia: ["Arquivologia"], [name]: ["Informática"] },
    noCourses: ["Noções de Informática", "Ciência da Computação"],
  },
  id: `pt-computing-alias-${index + 1}`,
  userInput: {
    examBlueprint: {
      name: "Disciplinas de concurso público",
      notes: [],
      subjects: [
        {
          group: null,
          name,
          questions: 10,
          topics: [
            "Organização e gerenciamento de arquivos e pastas no Windows",
            "Edição de textos, planilhas e apresentações no Microsoft Office",
            "Navegação na internet e uso de correio eletrônico",
          ],
          weight: null,
        },
        {
          group: null,
          name: "Arquivologia",
          questions: 5,
          topics: ["Classificação e avaliação de documentos de arquivo"],
          weight: null,
        },
      ],
      topicFrequency: [],
    },
    goal: "Preparação para concurso público",
    goalKind: "exam",
    language: "pt",
  },
}));

export const DISCIPLINE_ALIAS_CASES = [
  ...BUDGET_LIBRARY_CASES,
  ...BUDGET_UNLISTED_CASES,
  OAB_ETHICS_CASE,
  ...COMPUTING_ALIAS_CASES,
];
