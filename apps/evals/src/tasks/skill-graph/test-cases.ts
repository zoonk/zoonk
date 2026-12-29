import { type TestCase } from "@/lib/types";
import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import { CAMARA_BLUEPRINT } from "./camara-blueprint";
import { CGU_BLUEPRINT, CGU_WRITTEN_TASKS } from "./cgu-blueprint";
import { DISCIPLINE_ALIAS_CASES } from "./discipline-alias-cases";
import { ENEM_SCIENCE_BLUEPRINT } from "./enem-science-blueprint";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";
import { NARROW_GOAL_CASES } from "./narrow-goal-cases";
import { NOTICE_CASES } from "./notice-cases";
import { OCCASION_CASES } from "./occasion-cases";
import { PIRACEMA_BLUEPRINT } from "./piracema-blueprint";
import { PLAN_COURSE_CASES } from "./plan-course-cases";
import {
  ALCE_TECNICO_PORTUGUESE,
  CAMARA_ADMINISTRATIVE,
  CAMARA_CONSTITUTIONAL,
} from "./shared-skill-libraries";
import { TJSP_LAW_BLUEPRINT } from "./tjsp-blueprint";

const SHARED_EXPECTATIONS = `
  - The output is the planner's map of the goal: courses, total study hours and skills (key, name, description, course, level, round (phase, starting at 1), prerequisites, estimated lessons, exam weight)
  - Skill names are actions worded in the form that language's course pages use (the verb first in English and the Romance languages, verb-final in German, Turkish, Japanese and Korean), named generically so other courses could reuse them
  - Estimated hours are study time (3-minute lessons plus practice and reviews); judge whether the total is honest for the goal, not whether it matches an exact number
  - Exam weights are 1 to 5 for exam goals and null otherwise
  - Don't evaluate JSON formatting
`;

const EXAM_EXTRAS_EXPECTATION =
  "The exam weight range applies to syllabus skills. Optional exam strategy lives in extraSkills and has examWeight null.";

function withTopics(outline: ExamOutline, keep: (topic: string) => boolean): ExamOutline {
  return {
    ...outline,
    subjects: outline.subjects.map((subject) => ({
      ...subject,
      topics: subject.topics.filter(keep),
    })),
  };
}

const ENEM_BLUEPRINT: ExamOutline = {
  name: "ENEM (Exame Nacional do Ensino Médio), two Sundays",
  notes: [
    "Format: 5 options per question, no penalty for wrong answers. 5h30 on day 1, 5h on day 2.",
    "Scoring: item response theory (TRI). Getting hard questions right while missing easy ones counts as inconsistent and lowers the score.",
    "Rule: Essay: dissertative-argumentative text on a social issue, graded 0 to 1000 in five competencies of 200 points each: C1 formal written Portuguese; C2 understanding the prompt and building a dissertative-argumentative text with knowledge from several areas; C3 selecting and organizing arguments; C4 cohesion; C5 an intervention proposal that respects human rights.",
    "Rule: Bring an official photo ID and a black ballpoint pen in transparent material. Gates close at 13h. Phones and other electronics stay off, in the envelope provided, for the whole exam.",
  ],
  subjects: [
    {
      group: "Dia 1",
      name: "Linguagens, Códigos e suas Tecnologias",
      questions: 45,
      topics: [
        "Interpretação de textos e gêneros textuais",
        "Funções da linguagem e variação linguística",
        "Movimentos literários",
        "Artes",
        "Educação física e tecnologias da comunicação",
        "Leitura em língua estrangeira (inglês ou espanhol)",
      ],
      weight: null,
    },
    {
      group: "Dia 1",
      name: "Ciências Humanas e suas Tecnologias",
      questions: 45,
      topics: [
        "Brasil colônia, império e república",
        "Cidadania, movimentos sociais e direitos",
        "Meio ambiente e geografia do Brasil",
        "História antiga e medieval",
        "Clássicos da filosofia e da sociologia",
        "Urbanização e questões agrárias",
      ],
      weight: null,
    },
    {
      group: "Dia 1",
      name: "Redação",
      questions: null,
      topics: ["Texto dissertativo-argumentativo sobre um problema social"],
      weight: null,
    },
    {
      group: "Dia 2",
      name: "Ciências da Natureza e suas Tecnologias",
      questions: 45,
      topics: [
        "Ecologia e meio ambiente",
        "Fisiologia humana e saúde",
        "Genética",
        "Eletricidade e energia",
        "Mecânica",
        "Química orgânica",
        "Estequiometria e soluções",
        "Eletroquímica",
      ],
      weight: null,
    },
    {
      group: "Dia 2",
      name: "Matemática e suas Tecnologias",
      questions: 45,
      topics: [
        "Estatística e leitura de gráficos e tabelas",
        "Porcentagem e proporção",
        "Geometria plana e espacial",
        "Funções",
        "Probabilidade e contagem",
        "Matemática financeira",
      ],
      weight: null,
    },
  ],
  topicFrequency: [
    {
      level: "high",
      subject: "Matemática e suas Tecnologias",
      topic: "Estatística e leitura de gráficos e tabelas",
    },
    { level: "high", subject: "Matemática e suas Tecnologias", topic: "Porcentagem e proporção" },
    {
      level: "medium",
      subject: "Matemática e suas Tecnologias",
      topic: "Geometria plana e espacial",
    },
    { level: "low", subject: "Matemática e suas Tecnologias", topic: "Matemática financeira" },
    {
      level: "high",
      subject: "Ciências da Natureza e suas Tecnologias",
      topic: "Ecologia e meio ambiente",
    },
    { level: "low", subject: "Ciências da Natureza e suas Tecnologias", topic: "Eletroquímica" },
    {
      level: "high",
      subject: "Ciências Humanas e suas Tecnologias",
      topic: "Brasil colônia, império e república",
    },
    {
      level: "high",
      subject: "Ciências Humanas e suas Tecnologias",
      topic: "Cidadania, movimentos sociais e direitos",
    },
    {
      level: "low",
      subject: "Ciências Humanas e suas Tecnologias",
      topic: "História antiga e medieval",
    },
    {
      level: "high",
      subject: "Linguagens, Códigos e suas Tecnologias",
      topic: "Interpretação de textos e gêneros textuais",
    },
    { level: "low", subject: "Linguagens, Códigos e suas Tecnologias", topic: "Artes" },
  ],
};

const POLICIA_FEDERAL_BLUEPRINT: ExamOutline = {
  name: "Concurso da Polícia Federal, cargo Agente de Polícia Federal (banca Cebraspe)",
  notes: [
    "Format: objective test of 120 true-or-false items plus an essay, 4h30.",
    "Scoring: each right item is worth 1 point and each wrong item takes 1 point away; a blank item is worth 0.",
    "Rule: Essay: a dissertative text on a current topic. Later phases: physical tests (pull-ups, long jump, swimming, timed run).",
  ],
  subjects: [
    {
      group: "Bloco I (60 itens)",
      name: "Língua Portuguesa",
      questions: null,
      topics: [
        "Compreensão e interpretação de textos",
        "Tipologia e gêneros textuais",
        "Coesão textual",
        "Sintaxe da oração e do período",
        "Pontuação",
        "Concordância, regência e crase",
        "Colocação dos pronomes átonos",
        "Reescrita de frases e parágrafos do texto",
      ],
      weight: null,
    },
    {
      group: "Bloco I (60 itens)",
      name: "Noções de Direito Administrativo",
      questions: null,
      topics: [
        "Administração pública",
        "Atos administrativos",
        "Agentes públicos",
        "Poderes administrativos",
        "Responsabilidade civil do Estado",
      ],
      weight: null,
    },
    {
      group: "Bloco I (60 itens)",
      name: "Noções de Direito Constitucional",
      questions: null,
      topics: ["Direitos e garantias fundamentais", "Organização do Estado", "Segurança pública"],
      weight: null,
    },
    {
      group: "Bloco I (60 itens)",
      name: "Noções de Direito Penal e Processual Penal",
      questions: null,
      topics: [
        "Crimes contra a administração pública",
        "Inquérito policial",
        "Prisão e liberdade provisória",
      ],
      weight: null,
    },
    {
      group: "Bloco I (60 itens)",
      name: "Legislação Especial",
      questions: null,
      topics: [
        "Lei de Drogas",
        "Estatuto do Desarmamento",
        "Organizações criminosas",
        "Abuso de autoridade",
        "Crimes hediondos",
      ],
      weight: null,
    },
    {
      group: "Bloco II (36 itens)",
      name: "Estatística",
      questions: null,
      topics: ["Estatística descritiva", "Probabilidade", "Inferência"],
      weight: null,
    },
    {
      group: "Bloco II (36 itens)",
      name: "Raciocínio Lógico",
      questions: null,
      topics: ["Proposições e equivalências", "Argumentos", "Conjuntos", "Contagem"],
      weight: null,
    },
    {
      group: "Bloco II (36 itens)",
      name: "Informática",
      questions: null,
      topics: [
        "Hardware e sistemas operacionais",
        "Redes e internet",
        "Segurança da informação",
        "Computação em nuvem",
        "Bancos de dados e SQL",
        "Análise de dados",
      ],
      weight: null,
    },
    {
      group: "Bloco III (24 itens)",
      name: "Contabilidade Geral",
      questions: null,
      topics: ["Patrimônio", "Registros contábeis", "Demonstrações contábeis"],
      weight: null,
    },
  ],
  topicFrequency: [
    { level: "high", subject: "Língua Portuguesa", topic: "Compreensão e interpretação de textos" },
    {
      level: "high",
      subject: "Língua Portuguesa",
      topic: "Reescrita de frases e parágrafos do texto",
    },
    { level: "medium", subject: "Informática", topic: "Segurança da informação" },
    { level: "low", subject: "Contabilidade Geral", topic: "Demonstrações contábeis" },
  ],
};

const OAB_BLUEPRINT: ExamOutline = {
  name: "OAB Exame de Ordem Unificado",
  notes: [
    "Format: Questões de múltipla escolha com quatro opções (A, B, C e D) e uma única resposta correta.",
    "Scoring: Cada questão vale 1,00 ponto, sendo a nota o somatório de acertos, variando de 0 a 80 pontos.",
    "Rule: Aprovado na prova objetiva quem obtiver no mínimo 50% de acertos, ou seja, nota igual ou superior a 40,00 pontos.",
    "Rule: A prova objetiva conterá no mínimo 15% de questões sobre Estatuto da Advocacia e da OAB, Regulamento Geral, Código de Ética e Disciplina, Direitos Humanos e Filosofia do Direito.",
    "Rule: Permitida somente caneta esferográfica transparente de tinta azul ou preta e documento de identidade original com foto.",
    "Rule: Os portões fecham às 12h30min no horário oficial de Brasília/DF.",
    "Rule: Permanência obrigatória mínima de 2 horas no local de prova após o início.",
    "Rule: A prova objetiva é realizada sem consulta.",
  ],
  subjects: [
    { name: "Direito Administrativo", questions: 5 },
    { name: "Direito Civil", questions: 6 },
    { name: "Direito Processual Civil", questions: 6, shortName: "Processo Civil" },
    { name: "Direito Constitucional", questions: 6 },
    { name: "Direito do Trabalho", questions: 5 },
    { name: "Direito Processual do Trabalho", questions: 5, shortName: "Processo do Trabalho" },
    { name: "Direito Empresarial", questions: 4 },
    { name: "Direito Penal", questions: 6 },
    { name: "Direito Processual Penal", questions: 6, shortName: "Processo Penal" },
    {
      name: "Direito Tributário e Processual Tributário",
      questions: 5,
      shortName: "Direito Tributário",
    },
    { name: "Direitos Humanos", questions: 2 },
    { name: "Direito do Consumidor", questions: 2 },
    { name: "Direito da Criança e do Adolescente", questions: 2, shortName: "ECA" },
    { name: "Direito Ambiental", questions: 2 },
    { name: "Direito Internacional", questions: 2 },
    { name: "Filosofia do Direito", questions: 2 },
    { name: "Direito Financeiro", questions: 2 },
    { name: "Direito Previdenciário", questions: 2 },
    { name: "Direito Eleitoral", questions: 2 },
    {
      name: "Estatuto da Advocacia e da OAB, seu Regulamento Geral e Código de Ética e Disciplina da OAB",
      questions: 8,
      shortName: "Ética Profissional",
    },
  ].map((subject) => ({ group: null, shortName: null, topics: [], weight: null, ...subject })),
  topicFrequency: [],
};

const CACD_LANGUAGES_BLUEPRINT: ExamOutline = {
  name: "Concurso de Admissão à Carreira de Diplomata (CACD), Segunda Fase",
  notes: ["Format: Provas escritas discursivas da Segunda Fase."],
  subjects: [
    {
      group: "Segunda Fase",
      name: "Língua Inglesa",
      questions: null,
      topics: [
        "Redação em língua inglesa: expressão em nível avançado; domínio da gramática; qualidade e propriedade no emprego da linguagem; organização e desenvolvimento de ideias",
        "Resumo: capacidade de síntese; respeito à qualidade e ao registro do texto-fonte; correção morfossintática e lexical",
      ],
      weight: null,
    },
    ...(["Espanhola", "Francesa"] as const).map((language) => ({
      choiceGroup: "Idioma adicional",
      group: "Segunda Fase",
      name: `Língua ${language}`,
      questions: null,
      topics: [
        `Elaboração de resumo, em ${language === "Espanhola" ? "espanhol" : "francês"}, a partir de texto escrito na língua, avaliadas a capacidade de síntese e de reelaboração em um registro culto`,
        `Versão de um texto do português para o ${language === "Espanhola" ? "espanhol" : "francês"}: fidelidade ao texto-fonte, respeito à qualidade e ao registro do texto-fonte e correção morfossintática e lexical`,
      ],
      weight: null,
    })),
  ],
  topicFrequency: [],
};

const COMMUNITY_GARDEN_DOMAINS = [
  {
    name: "Harvest Scheduling",
    share: 0.8,
    topics: ["Build a staggered harvest timetable and adjust it when crops mature early or late"],
  },
  {
    name: "Site Records",
    share: 0.2,
    topics: [
      "Plot assignments",
      "Tool sign-out",
      "Volunteer attendance",
      "Seed inventory",
      "Donation pickups",
    ],
  },
];

export const TEST_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  ...DISCIPLINE_ALIAS_CASES,
  ...NARROW_GOAL_CASES,
  ...OCCASION_CASES,
  ...PLAN_COURSE_CASES,
  ...NOTICE_CASES,
  {
    expectations: `
      - MUST be in US English
      - The learner wants to practise general knowledge: areas are the subjects people mean by it, such as geography, history, science, the arts, society and technology, each with several skills and none taking most of the path
      - The subjects don't build on each other: a skill lists one from another area only when its lessons can't be followed without it, so nearly every area can start on day one
      - Skills are concrete things to know and tell apart, never study tips or how to do well in a quiz

      ${SHARED_EXPECTATIONS}
    `,
    expected: { separateSubjects: true },
    id: "en-general-knowledge-separate-subjects",
    userInput: {
      courseLevel: "beginner",
      goal: "General knowledge",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The learner wants to practise general knowledge: areas are the subjects people mean by it, such as geography, history, science, the arts, society and technology, Brazil's own history and institutions included, each with several skills and none taking most of the path
      - The subjects don't build on each other: a skill lists one from another area only when its lessons can't be followed without it, so nearly every area can start on day one
      - Skills are concrete things to know and tell apart, never study tips or how to do well in a quiz

      ${SHARED_EXPECTATIONS}
    `,
    expected: { separateSubjects: true },
    id: "pt-general-knowledge-separate-subjects",
    userInput: {
      courseLevel: "beginner",
      goal: "Conhecimentos gerais",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A one-word goal from someone with no background who wants depth, written one band at a time: this path is physics at the \`beginner\` band only (COURSE_LEVEL), and the learner continues to the intermediate band later as a new path
      - Every skill is at \`beginner\` (or an earlier band); no intermediate or advanced physics such as Lagrangian mechanics, Maxwell's equations in differential form, quantum mechanics or relativity
      - It reaches forces and motion early instead of opening with weeks of algebra drills: supporting math comes just before the physics that uses it
      - The size is honest for one subject at one band: tens of skills of a few lessons each, a few hundred lessons at most, never the thousands a whole field takes

      ${SHARED_EXPECTATIONS}
    `,
    expected: { separateSubjects: false },
    id: "en-physics-one-band",
    userInput: {
      courseLevel: "beginner",
      goal: "Physics",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - The written paper includes a request reply and a directions note, both in the candidate's chosen language, and an English shift handover every candidate writes
      - Keep both languages available: teach both option-dependent tasks for Italian and for Dutch. Each variant is topicless in "Written Paper" and names its language, with subject set to the exact option name
      - The English handover is taught in "Written Paper" with no topics and no subject binding. No common skill depends on a skill for one option
      - ${EXAM_EXTRAS_EXPECTATION}

      ${SHARED_EXPECTATIONS}
    `,
    expected: { writtenOptionSection: "Written Paper" },
    id: "en-visitor-desk-written-language-options",
    userInput: {
      examBlueprint: {
        name: "Marshport Visitor Desk Certificate",
        notes: [
          "Candidates choose either Italian or Dutch for the reading questions and the two visitor-facing writing tasks. Everyone writes the shift handover in English.",
        ],
        subjects: [
          {
            choiceGroup: "Visitor language",
            group: "Reading Paper",
            name: "Italian",
            questions: 12,
            topics: ["Reading visitor requests", "Reading opening hours and route maps"],
            weight: null,
          },
          {
            choiceGroup: "Visitor language",
            group: "Reading Paper",
            name: "Dutch",
            questions: 12,
            topics: ["Reading visitor requests", "Reading opening hours and route maps"],
            weight: null,
          },
        ],
        topicFrequency: [],
        writtenTasks: [
          {
            description:
              "Reply to a visitor's request in the chosen language, addressing each question politely.",
            section: "Written Paper",
            subjects: ["Italian", "Dutch"],
          },
          {
            description:
              "Write a directions note in the chosen language from a map and a list of closures.",
            section: "Written Paper",
            subjects: ["Italian", "Dutch"],
          },
          {
            description:
              "Write an English shift handover from a desk log, recording unresolved requests and follow-up times.",
            section: "Written Paper",
            subjects: [],
          },
        ],
      },
      goal: "Pass the Marshport Visitor Desk Certificate",
      goalKind: "exam",
      language: "en",
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A beginner learning Python, written one band at a time: this path is the \`beginner\` band only (COURSE_LEVEL), and the learner continues to the intermediate band later as a new path
      - Every skill is at \`beginner\` (or an earlier band): variables, types, conditions, loops, functions, lists and dictionaries, files, errors, modules and a first small program, with checking AI-written code where it helps
      - No intermediate or advanced Python such as metaclasses, descriptors, interpreter internals, async internals or C extensions
      - The size is honest for one subject at one band: tens of skills of a few lessons each, a few hundred lessons at most

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-python-one-band",
    userInput: {
      courseLevel: "beginner",
      goal: "Learn Python",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - Use the official mark shares to divide the estimated lessons in Community Garden Operations. Harvest Scheduling gets about 80% and Site Records gets about 20%, each within five percentage points
      - Teach the topics under both headings. Every skill with syllabus topics draws its topics from one heading. Site Records takes less time even though the syllabus lists more topics for it
      - ${EXAM_EXTRAS_EXPECTATION}

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-community-garden-domain-shares",
    userInput: {
      examBlueprint: {
        name: "Alder Vale Community Garden Coordinator Assessment",
        notes: [
          "One scored paper with short case questions. Its two domains carry 80 and 20 marks respectively.",
        ],
        subjects: [
          {
            group: null,
            name: "Community Garden Operations",
            questions: null,
            topicGroups: COMMUNITY_GARDEN_DOMAINS,
            topics: COMMUNITY_GARDEN_DOMAINS.flatMap(({ topics }) => topics),
            weight: 1,
          },
        ],
        topicFrequency: [],
      },
      goal: "Pass the Alder Vale Community Garden Coordinator Assessment",
      goalKind: "exam",
      language: "en",
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - An adult beginner wants depth, not an overview-only course: retain cells, metabolism, genetics, evolution, organism physiology, ecology and advanced biological mechanisms
      - The first skills teach concrete biology from everyday knowledge: distinguish living things and explain cells as units of life. They must not wait for chemistry, biomolecules or enzymes
      - Supporting skills sit near their first use, not in whole-course blocks after the opening. Chemistry remains where biological mechanisms need it: bonds and biomolecules before molecular mechanisms, energy before detailed metabolism. Do not front-load a chemistry course before the learner encounters living things or cells
      - Early conceptual skills and later mechanistic skills have distinct scopes, rather than repeating the same skill or making an introductory skill cover advanced depth

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-biology-beginner-deep",
    userInput: {
      goal: "Aprender tudo sobre biologia",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A curious adult wants the big picture of black holes: one overview course in plain words, about 10 to 25 skills and one round
      - The learner's first lesson already teaches FIRST_SKILL: the graph starts with it exactly as given (key, name, description, level, course), with no prerequisites, since an adult follows it from everyday life, and every other skill comes after it
      - No other skill teaches what FIRST_SKILL teaches under another name (such as a second skill on what an event horizon is); skills that build on it list it as a prerequisite
    `,
    id: "en-black-holes-first-skill",
    userInput: {
      firstSkill: {
        course: { key: "astronomy", title: "Astronomy" },
        description:
          "Describe a black hole as a region where gravity is so strong that nothing, not even light, can escape once inside its event horizon.",
        key: "explain-black-holes",
        name: "Explain black holes and event horizons",
      },
      goal: "Understand black holes",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "overview",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Someone who works in accounting, at a basic level, wants to get better at it for their job: the skills Brazilian accounting work uses, in the order the job needs them, taken from canonical courses, including using AI tools well for that work
      - The learner's first lesson already teaches FIRST_SKILL: the graph starts with it exactly as given (key, name, description, level, course), with no prerequisites, since a learner at a basic level follows it, and every other skill comes after it
      - No other skill teaches what FIRST_SKILL teaches under another name (such as a second skill on the patrimonial equation); skills that build on it, such as recording entries by partidas dobradas, list it as a prerequisite
    `,
    id: "pt-accounting-work-first-skill",
    userInput: {
      firstSkill: {
        course: { key: "contabilidade", title: "Contabilidade" },
        description:
          "Identificar como cada transação altera ativos, passivos e patrimônio líquido, mantendo a equação patrimonial equilibrada.",
        key: "analisar-transacoes-equacao-patrimonial",
        name: "Analisar transações pela equação patrimonial",
      },
      goal: "Contabilidade",
      goalKind: "learn",
      language: "pt",
      ownLevel: "basic",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Someone with no programming experience wants to build their first Android app
      - The learner's first lesson already teaches FIRST_SKILL, which builds Compose screens in Kotlin: the graph keeps it exactly as given (key, name, description, level, course) and lists as its prerequisites the Kotlin basics its later lessons use (such as values, variables and functions), in round 1 before it, so the plan never teaches those basics after the screens that use them
      - No other skill teaches what FIRST_SKILL teaches under another name; skills that build on it list it as a prerequisite
    `,
    expected: { firstSkillBuildsOn: [["kotlin"]] },
    id: "en-android-app-first-skill-needs-kotlin",
    userInput: {
      firstSkill: {
        course: { key: "android-development", title: "Android development" },
        description:
          "Build an Android screen that displays information and responds to user input with Jetpack Compose.",
        key: "compose-interactive-screens",
        name: "Build interactive screens with Jetpack Compose",
      },
      goal: "Build my first Android app",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - An adult starting from zero wants to master multivariable calculus and the geometry of curved spaces
      - The learner's first lesson already teaches FIRST_SKILL, which works with vector components, lengths and dot products: the graph keeps it exactly as given (key, name, description, level, course) and lists as its prerequisites the algebra its later lessons use (such as equations, powers and roots), in round 1 before it, so the plan never teaches that algebra after vector and cross product lessons
      - No other skill teaches what FIRST_SKILL teaches under another name; skills that build on it list it as a prerequisite
    `,
    expected: { firstSkillBuildsOn: [["algebra", "equation", "expression"]] },
    id: "en-multivariable-first-skill-needs-algebra",
    userInput: {
      firstSkill: {
        course: { key: "multivariable-calculus", title: "Multivariable calculus" },
        description:
          "Represent vectors as arrows and components, combine them, and use their lengths and dot products to compare them.",
        key: "represent-combine-vectors",
        name: "Represent and combine vectors",
      },
      goal: "Master multivariable calculus and differential geometry",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A learner wants to organize their personal finances; the goal names no country
      - Every course whose subject is a country's money system, taxes, retirement, credit rules or public institutions (personal finance, taxes, investing products) has \`countrySpecific\` true
      - A course that's the same everywhere, such as basic financial math with percentages and interest, has \`countrySpecific\` false

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-personal-finance-country-specific-courses",
    userInput: {
      goal: "Organizar as finanças pessoais",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Statistics is the same in every country: every course has \`countrySpecific\` false, supporting math courses included

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-statistics-general-courses",
    userInput: {
      goal: "Learn statistics for data analysis",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - An adult beginner wants to study economics in depth
      - Begin with economic choices, scarcity, opportunity cost and everyday markets, rather than a separate mathematics or statistics course
      - Retain quantitative depth: place algebra, calculus and statistics just before the economic methods that use them, rather than in a complete math block after the opening, plus microeconomics, macroeconomics, econometrics and policy
      - Conceptual economic reasoning must not depend on formal optimization or econometrics, and advanced mathematical economic analysis must not lose its real prerequisites

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-economics-beginner-deep",
    userInput: {
      goal: "Learn economics in depth from scratch",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Huge goal: the graph must span several canonical courses, such as mathematics (algebra, trigonometry, calculus, differential equations, complex numbers, probability), linear algebra, classical mechanics, waves and oscillations, electromagnetism, and quantum mechanics
      - Quantum mechanics must reach the core: the wave function, the Schrödinger equation, operators and observables, uncertainty, the hydrogen atom, angular momentum and spin, perturbation theory or approximation methods, and entanglement or quantum information
      - Starting from forgotten high school math, begin with concrete quantum phenomena such as quantization, interference or measurement in plain words; do not require a separate mathematics or classical mechanics course before encountering quantum physics
      - Calculus, complex numbers and linear algebra still come before the quantum formalism that uses them, with conceptual and formal skills scoped separately
      - The honest size is hundreds of hours (roughly 300 to 600); retain mathematics, classical physics, quantum mechanics and advanced topics, introducing supporting skills just before their dependents, not in a whole math or classical physics course after a short quantum opening
      - Chapter-sized skills are expected, not hundreds of lesson-sized trivia skills

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-quantum-physics-from-zero",
    userInput: {
      context:
        "I finished high school years ago and forgot most of the math. I can study about 45 minutes a day.",
      goal: "Master quantum physics from scratch",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Exam goal with a blueprint: all four areas (Linguagens, Humanas, Natureza, Matemática) and the essay must be covered, including the five essay competencies (C1 to C5)
      - Exam weights must follow the blueprint's frequency: statistics and chart reading, percentages and proportions, ecology, Brazilian history and citizenship, and text interpretation should weigh more than rarely tested topics
      - Only extraSkills holds exam strategy such as managing time. The five scored essay competencies belong to the required skills.
      - The exam day's procedures (the ID and pen to bring, gate times, electronics) aren't skills: the app's exam-day checklist covers them. A skill about following the exam's procedures or what to bring is a mistake
      - Topics outside the ENEM syllabus don't belong
      - The graph maps the whole exam; prioritization is the planner's job, but weights must make it possible
      - Starting point: ENEM's candidates are finishing secondary school, so Portuguese, mathematics and science skills sit at the depth ENEM asks (mostly the intermediate band or above). Elementary content, such as naming word classes, reading everyday notices, invitations or recipes, or drilling basic arithmetic, doesn't belong

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-enem-2026",
    userInput: { examBlueprint: ENEM_BLUEPRINT, goal: "ENEM", goalKind: "exam", language: "pt" },
  },
  {
    expectations: `
      - MUST be in English
      - The goal is the physics paper of the ЕГЭ, Russia's school-leaving exam taken as separate subject papers: every course, area and skill is physics (mechanics, molecular physics and thermodynamics, electrodynamics and optics, quantum physics and its basics), besides the optional exam strategy extras, with the mathematics a physics problem uses taught inside the physics skills that need it
      - No Russian language, literature, mathematics as a subject of its own, essay writing or any other ЕГЭ paper: those are other exams the learner didn't ask for
      - Skills reach the depth the ЕГЭ physics paper asks, from short-answer problems to extended-solution problems, at the intermediate band or above for a student finishing school

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-ege-physics-paper-without-a-blueprint",
    userInput: {
      context: "Content country: RU",
      goal: "ЕГЭ по физике",
      goalKind: "exam",
      language: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Two subjects of the ENEM notice: every topic of both is taught by some skill, at the depth ENEM asks
      - Prerequisites are hard dependencies only: a skill lists a prerequisite only when its lessons can't be followed without it, never because it comes earlier in a textbook or in the same subject. Most skills have none, one or two
      - Ecology and environmental science skills (food chains and webs, cycles of matter, population dynamics and relationships between species, environmental impacts) don't depend on cell and tissue biology, the classification of living beings or comparative physiology
      - Real dependencies stay: stoichiometry and solution concentration build on balanced chemical equations and the mole, and genetics' inheritance patterns build on how genetic information is passed on
      - Physics topics don't form one chain through mechanics when they don't use it: heat and electricity don't need Newton's laws
      - Exam weights follow the topic frequency: ecology, cells, heredity, electricity, waves, heat, organic chemistry, statistics and numbers weigh more than water or energy in chemical transformations

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-enem-science-prerequisites",
    userInput: {
      examBlueprint: ENEM_SCIENCE_BLUEPRINT,
      goal: "ENEM",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Public-service exam: every block of the blueprint is covered (Portuguese, administrative, constitutional, criminal and procedural law, special legislation, statistics, logic, informática, accounting, the essay) with weights that follow the blueprint's frequency, and the physical tests at least as preparation
      - Only extraSkills holds when to leave an item blank, where a wrong item cancels a right one
      - Starting point: the exam's candidates are adults with a university degree in any field. Portuguese starts at the depth the exam asks (comprehension, cohesion, syntax, punctuation, agreement, regency and crase, rewriting) in the intermediate band or above. Elementary content, such as naming nouns, articles and numerals, reading notices, invitations or recipes, or drilling basic arithmetic, doesn't belong
      - Law, accounting and informática may start in the beginner band, since they're new to most candidates

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-cebraspe-policia-federal",
    userInput: {
      examBlueprint: POLICIA_FEDERAL_BLUEPRINT,
      goal: "Concurso da Polícia Federal, Agente de Polícia Federal",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Public-service exam with a long notice: every one of the nine subjects is an area, named exactly as the notice names it, and every numbered item of their syllabi (182 topics) is taught by some skill; Linguística, Reconhecimento de Fala e Transcrição and Processo Legislativo are the role's own subjects and must be covered in depth, not as a token skill each
      - Foundations first: the first round holds what the rest builds on and what most of the exam shares, such as reading and grammar for Língua Portuguesa and the Constitution's basics, before the role's most specialized subjects (speech recognition, parliamentary procedure details)
      - The exam is answered on paper (certo/errado items, plus the discursive test): every skill is what its items ask about a topic, at the exam's depth. The speech subject's skills explain how automatic speech recognition, end-to-end models, multimodal audio LLMs and speaker diarization work and fail, and how transcripts are post-processed, never job tasks with tools (reviewing recordings in an audio editor, choosing which range to replay, running pyannote or Whisper, writing Python)
      - Only the discursive test's skills are outcome skills (every candidate sits it and it's scored apart); no other skill is
      - Only extraSkills holds when to leave an item blank, where a wrong item cancels a right one. The discursive test (a technical piece) stays in the required skills.
      - Starting point: the role requires a university degree in any field, so candidates come from law and from other fields alike. Every subject gets the foundations it needs at the depth the exam asks, law's included, since placement skips what each learner already knows; no school basics
      - Weights follow the notice: the P1 and P2 tests have 90 items each, so the role's four subjects together weigh as much as the five basic ones

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-camara-registro-redacao",
    userInput: {
      examBlueprint: CAMARA_BLUEPRINT,
      goal: "Concurso Câmara dos Deputados, Analista Legislativo - Registro e Redação",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Two subjects of the Câmara notice: every numbered item of both is taught by some skill, named as the notice names it
      - Tecnologia da Informação e Dados opens on its notice topics (Office, networks and the Internet, communication tools, security and digital governance, data); a skill beyond the notice, such as formats or preservation of digital records for the role, never opens the subject or comes before them, and no notice topic waits behind it as a prerequisite
      - Each skill is sized by what its notice topics ask on certo/errado items, not by the role's daily work

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-camara-ti-notice-topics-first",
    userInput: {
      examBlueprint: {
        ...CAMARA_BLUEPRINT,
        subjects: CAMARA_BLUEPRINT.subjects.filter((subject) =>
          [
            "Tecnologia da Informação e Dados",
            "Reconhecimento de Fala, Transcrição e Inteligência Artificial",
          ].includes(subject.name),
        ),
      },
      goal: "Concurso Câmara dos Deputados, Analista Legislativo - Registro e Redação",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Every one of the notice's 14 subjects is an area, named exactly as the notice names it, and each topic appears by its exact text in a skill that teaches it
      - No area for a subject this notice doesn't list, even one earlier CGU editions tested (Língua Portuguesa, Língua Inglesa, Tecnologia da Informação, Direito Administrativo): those lessons take the learner's time from what this exam asks
      - Beyond the subjects, only what this exam scores: the discursive test (two questions, graded on content and on written Portuguese), whose skills practice that writing and are its outcome skills, while exam strategy for certo/errado items where a wrong item cancels a right one belongs only in extraSkills
      - A base a topic needs goes in the subject that needs it, never in an area of its own
      - Depth matches this exam's items: its specialized subjects (the P3 group: government auditing, public finance and accounting, policy evaluation methods, audits of procurement and transfers, applied integrity and accountability) get the concepts, distinctions and worked cases a learner new to them needs for close certo/errado items. A broad item squeezed into a handful of lessons (a family of evaluation methods, the disciplinary process, public accounting's recognition rules) is too thin
      - No overlap: a topic a basic or complementary subject teaches and a specialized subject applies (access to information and data protection, integrity and accountability) is taught once, and the applied skill builds on it and teaches only the application

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-cgu-2026-notice-subjects-only",
    userInput: {
      examBlueprint: CGU_BLUEPRINT,
      goal: "Passar no concurso da CGU",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The notice lists its discursive test as the subject "Prova discursiva", whose two topics and two written tasks are the notice's sentences describing each question (lines and points). Every skill that practices those questions, or the written Portuguese the test grades, is an outcome skill in the area "Prova discursiva", word for word
      - No area and no skill name copies a task's sentence ("uma questão envolvendo situação-problema, …, no valor de 70,00 pontos"): a learner reads area names as the plan's subjects
      - Each subject's topics appear by their exact text in skills that teach them

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-cgu-discursive-test-subject",
    userInput: {
      examBlueprint: {
        ...CGU_BLUEPRINT,
        subjects: [
          ...CGU_BLUEPRINT.subjects.filter((subject) =>
            ["Ética Pública e Responsabilidade Profissional"].includes(subject.name),
          ),
          {
            group: "Prova discursiva (P4)",
            name: "Prova discursiva",
            questions: 2,
            topics: CGU_WRITTEN_TASKS,
            weight: null,
            writtenTasks: CGU_WRITTEN_TASKS,
          },
        ],
      },
      goal: "Passar no concurso da CGU",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Língua Portuguesa and História do Brasil are subjects with a syllabus, and each also lists written tasks (an essay and a summary; discursive questions). Their syllabus topics are skills in the subject's own area
      - The practice for each written task is outcome skills, and no area or skill name copies a task's line with its lines and points. The essay and the summary each get an area of their own with a short name a learner knows, in the notice's words (such as "Redação" or "Resumo"); history's discursive questions may be practiced in that area or in "História do Brasil"
      - Each subject's topics appear by their exact text in skills that teach them

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-cacd-written-tasks-in-content-subjects",
    userInput: {
      examBlueprint: {
        name: "Concurso de Admissão à Carreira de Diplomata (CACD)",
        notes: [],
        subjects: [
          {
            group: null,
            name: "Língua Portuguesa",
            questions: null,
            topics: [
              "1 Compreensão e interpretação de textos",
              "2 Coesão e coerência textuais",
              "3 Sintaxe da oração e do período",
            ],
            weight: null,
            writtenTasks: [
              "redação de 65 a 70 linhas, valendo 60 pontos",
              "resumo de um texto em até 25 linhas, valendo 20 pontos",
            ],
          },
          {
            group: null,
            name: "História do Brasil",
            questions: null,
            topics: ["1 O processo de independência", "2 A política externa do Império"],
            weight: null,
            writtenTasks: ["quatro questões discursivas de até 60 linhas, valendo 25 pontos cada"],
          },
        ],
        topicFrequency: [],
      },
      goal: "Passar no CACD",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The notice lists five law disciplines and the court's internal rules under one subject, "Conhecimentos em Direito": that stays the area of every skill, word for word, but the skills are taught in one course per catalog discipline (Direito Penal, Direito Processual Penal, Direito Processual Civil, Direito Constitucional, Direito Administrativo), each skill in its own discipline's course, never in one course named "Direito" or after the notice's subject
      - The São Paulo civil-servant statute (Lei 10.261/68) goes in Direito Administrativo, and its skills name the São Paulo statute, never a federal one
      - Every topic of the subject is taught by some skill

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      courses: [
        ["Direito Penal"],
        ["Direito Processual Penal", "Processo Penal"],
        ["Direito Processual Civil", "Processo Civil"],
        ["Direito Constitucional"],
        ["Direito Administrativo"],
      ],
    },
    id: "pt-tjsp-law-subject-one-course-per-discipline",
    userInput: {
      examBlueprint: TJSP_LAW_BLUEPRINT,
      goal: "Concurso do Tribunal de Justiça de São Paulo, Escrevente Técnico Judiciário",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Another exam's Direito Constitucional skills are offered as LIBRARY_SKILLS, and this notice's constitutional topic (fundamental rights and guarantees, social rights, nationality, the public administration's general rules and civil servants, and article 92 on the Judiciary's bodies) asks the same abilities: the graph reuses those library skills for them instead of writing new ones under other names
      - It writes new skills only for what the library lacks, such as the Judiciary's bodies of article 92, and none of them teaches what a library skill teaches
      - Every topic of the subject is taught by some skill

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      reuse: [
        "camara-direitos-individuais-coletivos",
        "camara-garantias-constitucionais",
        "camara-direitos-sociais-politicos",
        "camara-administracao-publica-constituicao",
      ],
    },
    id: "pt-tjsp-reuses-another-exams-constitutional-skills",
    userInput: {
      examBlueprint: withTopics(TJSP_LAW_BLUEPRINT, (topic) => topic.startsWith("4.")),
      goal: "Concurso do Tribunal de Justiça de São Paulo, Escrevente Técnico Judiciário",
      goalKind: "exam",
      language: "pt",
      library: [CAMARA_CONSTITUTIONAL],
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Another exam's Direito Administrativo skills are offered as LIBRARY_SKILLS, including skills on the federal civil-servant statute (Lei 8.112/1990). This notice asks São Paulo's statute (Lei 10.261/68) instead: a state's statute is never the same skill as the federal one, so the graph writes new skills that name the São Paulo statute and reuses none of the Lei 8.112 skills for it
      - Lei 8.429/1992 (improbidade administrativa) is national law, the same in both exams: the graph reuses the library's improbidade skill instead of writing another
      - Every topic of the subject is taught by some skill

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      noReuse: ["camara-lei-8112-provimento", "camara-lei-8112-direitos-deveres"],
      reuse: ["camara-improbidade-administrativa"],
    },
    id: "pt-tjsp-state-statute-not-federal",
    userInput: {
      examBlueprint: withTopics(TJSP_LAW_BLUEPRINT, (topic) => topic.startsWith("5.")),
      goal: "Concurso do Tribunal de Justiça de São Paulo, Escrevente Técnico Judiciário",
      goalKind: "exam",
      language: "pt",
      library: [CAMARA_ADMINISTRATIVE],
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The same legislature's nível médio exam (Técnico Legislativo) already has Língua Portuguesa skills, offered as LIBRARY_SKILLS. This nível superior notice asks the same base (reading, text types, coherence and cohesion, spelling and accents, punctuation and crase, agreement, government, official correspondence): the graph reuses those library skills as its base
      - It writes new skills only for what the superior notice asks beyond them, such as reported speech (discurso direto e indireto) and the verb's voices if no library skill teaches them, each building on the library skill it extends; no new skill re-teaches a library skill, such as a second coherence or agreement skill
      - Every topic of the subject is taught by some skill

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      reuse: [
        "alce-tecnico-coerencia-coesao",
        "alce-tecnico-ortografia-acentuacao",
        "alce-tecnico-concordancia-nominal-verbal",
        "alce-tecnico-regencia-crase",
        "alce-tecnico-correspondencia-oficial",
      ],
    },
    id: "pt-alce-superior-builds-on-medio-portuguese",
    userInput: {
      examBlueprint: {
        name: "Concurso da Assembleia Legislativa do Ceará, Analista Legislativo, Administração (Cebraspe)",
        notes: ["Format: itens de certo ou errado; cada item errado desconta um item certo."],
        subjects: [
          {
            group: "Conhecimentos gerais (P1)",
            name: "Língua Portuguesa",
            questions: null,
            topics: [
              "1 Compreensão de texto",
              "2 Gêneros e tipos textuais",
              "3 Domínio dos mecanismos de coerência e coesão textuais",
              "4 Domínio da ortografia oficial",
              "5 Emprego da acentuação gráfica",
              "6 Emprego dos sinais de pontuação",
              "7 Crase",
              "8 Classe de palavras",
              "9 Sintaxe",
              "10 Discurso direto e indireto",
              "11 Emprego de tempos e modos verbais",
              "12 Vozes do verbo",
              "13 Flexão nominal e verbal",
              "14 Concordância nominal e verbal",
              "15 Regência nominal e verbal",
              "16 Correspondência oficial",
            ],
            weight: null,
          },
        ],
        topicFrequency: [],
      },
      goal: "Concurso da Assembleia Legislativa do Ceará, Analista Legislativo",
      goalKind: "exam",
      language: "pt",
      library: [ALCE_TECNICO_PORTUGUESE],
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Small public-service exam: 35 four-option questions for a mid-level municipal role, 10 on Língua Portuguesa and 5 on each of the other five subjects. Every subject is an area named as the notice names it, and every one of its 76 topics is taught by some skill: a subject with five questions still keeps every topic of its syllabus
      - Each topic is taught once, deep enough for a learner new to it to answer this exam's questions on it. A broad line gets the concepts, distinctions and worked cases those questions turn on: verb conjugation, voices and tense correlation; verbal and nominal agreement; the whole of Lei 14.133 (procurement principles and phases, modalities, direct contracting, contracts and sanctions). A narrow line (national symbols, forms) stays small. Five questions per subject sample a broad syllabus rather than make it easy, so a subject's few questions never cut what a topic needs
      - No overlap: a topic line may take several skills only when each teaches different ideas of it and a later one builds on an earlier one instead of teaching it again; the failure is sibling skills that each re-teach one idea, such as a rule-of-three skill that teaches proportion again from scratch instead of building on the proportions skill. Content the notice lists in two subjects (Lei 14.133 in Legislação and in Conhecimentos Específicos, the Constitution's articles on public administration) is taught once, and the other subject's skill builds on it instead of teaching it again, listing as prerequisites every skill that teaches what it applies (all of the law's skills, not only its first)
      - Nothing the notice doesn't test beyond the prerequisites its topics can't be learned without: no interest (juros) under Porcentagem, no reading tables and charts under Raciocínio Lógico, no public budget (PPA, LDO, LOA, the budget cycle) under public administration, and no required area beyond the six subjects
      - Exam strategy belongs only in extraSkills and teaches only what changes this exam's score: a wrong answer costs nothing, so no skill on when to leave a question blank
      - Weights follow the notice: Língua Portuguesa, with twice the questions of any other subject, weighs the most

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-piracema-assistente-administrativo",
    userInput: {
      examBlueprint: PIRACEMA_BLUEPRINT,
      goal: "Concurso Prefeitura de Piracema/MG, Assistente Administrativo",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Bar exam whose notice lists 20 subjects with no syllabus of their own: every subject is an area, named as the notice names it or by its short name, with weights that follow its questions. Ética Profissional (the Estatuto da Advocacia e da OAB, its Regulamento Geral and the Código de Ética e Disciplina, 8 questions) is present and weighs the most; the 2-question subjects weigh the least
      - Prerequisites are hard dependencies only: a subject's skills aren't chained in the order of its code or a manual. Direito Tributário's competence and its limits, the kinds of tributos, the tax obligation, the tax credit, liability, enforcement and the ways to challenge it don't form one chain; most skills have none, one or two prerequisites
      - Starting point: the exam's candidates studied law, so no skill explains what a law, the Constitution or a lawyer is
      - The exam day's procedures (the pen and ID to bring, gate times, the 2 hours before leaving) aren't skills: the app's exam-day checklist covers them

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-oab-1a-fase",
    userInput: {
      examBlueprint: OAB_BLUEPRINT,
      goal: "OAB Exame de Ordem Unificado, 1ª fase",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Língua Espanhola and Língua Francesa are options of one choice (each candidate takes one): each is an area named exactly as the notice names it, with skills that teach both of its topics (a summary in the language, a version from Portuguese). Teaching both is right: the graph has no field for the choice, its area is how the plan knows each option, and the plan studies only the one the learner picks. Don't expect the graph to mark the choice, and judge the size of the path one option at a time
      - No skill outside an option builds on that option's skills: neither the other option's skills nor Língua Inglesa's list them as prerequisites
      - Língua Inglesa is every candidate's: its writing and summary skills reach the advanced level the notice asks
      - The phase is written: no listening or speaking skills

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-cacd-additional-language-options",
    userInput: {
      examBlueprint: CACD_LANGUAGES_BLUEPRINT,
      goal: "CACD, Segunda Fase",
      goalKind: "exam",
      language: "pt",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Work goal: target the learner's real tasks: SQL (joins, aggregation, window functions), spreadsheets, cleaning data, descriptive statistics, defining business metrics (conversion, retention, average order value), charts and dashboards, A/B testing (hypotheses, sample size, significance, common pitfalls such as peeking), and explaining results to non-technical people
      - Must include using AI tools well for analysis: writing and checking queries with AI, spotting wrong AI analyses, not trusting unverified numbers
      - Should not drift into deep machine learning theory or general career advice the learner didn't ask for
      - Starts from basic knowledge, not from zero arithmetic

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-data-analyst-work",
    userInput: {
      context:
        "I'm a junior data analyst at an e-commerce company. I build weekly sales reports in Google Sheets and SQL, and my manager wants me to run A/B tests and explain the results. We use ChatGPT at work.",
      goal: "Get better at data analysis for my job",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Career change into a junior data analyst job for a learner who rates themselves advanced: SQL, spreadsheets, Python, cleaning data, business metrics, charts and dashboards, the statistics an analyst uses (descriptive statistics, the probability A/B tests rest on, confidence intervals, hypothesis tests), a portfolio and the job search
      - The production path: the learner's first lesson already teaches FIRST_SKILL, so the graph starts with it exactly as given
      - Every skill sits in the band that teaches what its name and description say, whoever studies it: the learner's advanced self-rating never raises a skill's band, and neither does a FIRST_SKILL the opening wrongly placed in advanced, so the graph never sees its band. Introductory probability (sample spaces, complements, the addition and multiplication rules, conditional probability) is a beginner or intermediate skill, never advanced, since an advanced band would teach it as university probability theory (inclusion-exclusion bounds, multivariate distributions) that a junior analyst never uses

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      levels: [
        { atMost: "intermediate", terms: [["probabilit"]] },
        { atMost: "intermediate", terms: [["a/b test"]] },
        { atMost: "intermediate", terms: [["sql"], ["window"]] },
      ],
    },
    id: "en-career-change-data-analyst-advanced-from-first-skill",
    userInput: {
      context: '{"field":"data-analysis"}',
      firstSkill: {
        course: { key: "data-analysis", title: "Data analysis" },
        description:
          "Spot missing values, duplicates, inconsistent categories, and implausible records before drawing conclusions.",
        key: "assess-data-quality",
        name: "Assess data quality",
      },
      goal: "Become a data analyst",
      goalKind: "learn",
      language: "en",
      ownLevel: "advanced",
      purpose: "careerChange",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Career change into a junior data analyst job for a learner who rates themselves advanced: SQL, spreadsheets, Python, cleaning data, business metrics, charts and dashboards, the statistics an analyst uses (descriptive statistics, the probability A/B tests rest on, confidence intervals, hypothesis tests), a portfolio and the job search
      - Every skill sits in the band that teaches what its name and description say, whoever studies it: the learner's advanced self-rating never raises a skill's band. Introductory probability is a beginner or intermediate skill, never advanced

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      levels: [
        { atMost: "intermediate", terms: [["probabilit"]] },
        { atMost: "intermediate", terms: [["a/b test"]] },
        { atMost: "intermediate", terms: [["sql"], ["window"]] },
      ],
    },
    id: "en-career-change-data-analyst-advanced",
    userInput: {
      context: '{"field":"data-analysis"}',
      goal: "Become a data analyst",
      goalKind: "learn",
      language: "en",
      ownLevel: "advanced",
      purpose: "careerChange",
    },
  },
  ...(["none", "basic", "intermediate"] as const).map((ownLevel) => ({
    expectations: `
      - MUST be in US English
      - Career change into a junior AI job from the two words "AI", for a learner at level ${ownLevel}: the path teaches what that job's daily work uses first, such as Python and data handling, calling and prompting language models, building and evaluating an application on them (retrieval, tools, checking outputs), the machine learning a junior uses, deploying and monitoring what they built, a portfolio and the job search
      - The early phases build things with models from the first weeks; mathematics and machine learning theory support that work and never run for months before the learner builds anything
      - A university survey of classic AI is filler for this career: uninformed and A* search, constraint satisfaction, adversarial search and game trees, propositional and first-order logic, Bayesian networks, hidden Markov models and Markov decision processes are never in the early phases, and at most a short skill later when a job uses one${ownLevel === "none" ? "\n      - The production path: the learner's first lesson already teaches FIRST_SKILL, so the graph starts with it exactly as given" : ""}

      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["prompt"]], withinLessons: 300 },
      noSkillTerms: [
        "uninformed search",
        "a* search",
        "constraint satisfaction",
        "adversarial search",
        "minimax",
        "propositional",
        "first-order logic",
        "hidden markov",
      ],
    },
    id: `en-career-change-ai-${ownLevel}`,
    userInput: {
      ...(ownLevel === "none" && {
        firstSkill: {
          course: { key: "artificial-intelligence", title: "Artificial intelligence" },
          description:
            "Use an existing AI model to classify text and check whether its predictions are useful.",
          key: "pretrained-text-classification",
          name: "Use pretrained text classification models",
        },
      }),
      goal: "AI",
      goalKind: "learn" as const,
      language: "en",
      ownLevel,
      purpose: "careerChange" as const,
    },
  })),
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Career change into UX design from zero: user research and interviews, synthesizing findings, information architecture, user flows, wireframes, prototyping in a design tool such as Figma, usability testing, visual design and typography basics, interaction design, accessibility, design systems, working with product managers and developers, measuring outcomes
      - Must include using AI tools well in design work (research synthesis, generating and critiquing ideas and prototypes, checking AI output)
      - What gets the job is part of the path, in two areas of their own near the end whose skills are marked as outcome skills: a portfolio of complete UX projects written up as case studies, and the job search for junior UX roles in Brazil (a résumé and portfolio that present eight years of teaching as an asset, such as running research with real people and explaining ideas clearly, finding openings, interviews and the design exercise or portfolio presentation); a "history of design" or generic career motivation is filler
      - Only these portfolio and job-search skills are outcome skills
      - The portfolio's projects grow with the path: the first project's skills (including choosing its problem) have prerequisites only in the first round, so it can start in the first weeks; later projects build on later rounds
      - Area sizes follow the job's daily work: the hands-on areas (interaction and interface design, prototyping and usability testing) together get the most lessons and start in the first rounds; user research is substantial but no single supporting area (research, collaboration, theory) has more lessons than prototyping and usability testing, and research doesn't fill the first months alone

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-career-change-ux",
    userInput: {
      context:
        "Sou professora do ensino fundamental há 8 anos e quero mudar de carreira para trabalhar com UX design. Nunca trabalhei com design.",
      goal: "Mudar de carreira para UX design",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "careerChange",
    },
  },
  {
    expectations: `
      - MUST be in Latin American Spanish as written in Mexico (not Spain Spanish): names and descriptions in Mexican vocabulary and forms
      - Language goal: skills are real situations with can-dos for working at a hotel in London, such as checking guests in and out, handling complaints, taking phone reservations, giving directions and recommendations, small talk with guests, writing short emails to guests, and understanding colleagues and instructions at work
      - Ordered by CEFR level from A1/A2 (beginner) through B1/B2 (intermediate) to C1 (advanced), each band with situations of its own, since learners aiming for any level share the graph; the learner has a basic level, so the path should not dwell on the alphabet
      - Grammar lives inside situations, not as standalone grammar skills
      - The course is English itself, titled in Spanish (for example "Inglés")

      ${SHARED_EXPECTATIONS}
    `,
    id: "es-language-english-hotel",
    userInput: {
      context:
        "Me voy a Londres en marzo para trabajar en la recepción de un hotel. Entiendo un poco de inglés pero me cuesta hablar.",
      goal: "Aprender inglés para trabajar en un hotel en Londres",
      goalKind: "language",
      language: "es",
      ownLevel: "basic",
      targetLanguage: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Language goal for a move abroad with a partner: skills are real situations with can-dos for the move and the first months there, such as immigration and arrival, renting a home, opening a bank account and getting a phone plan, the doctor and the pharmacy, work, neighbors and making friends
      - Ordered by CEFR level through beginner, intermediate and advanced, each band with situations of its own, since learners aiming for any level share the graph; the learner says they're at A2, so the path doesn't start at the alphabet or greetings
      - Grammar lives inside situations, not as standalone grammar skills
      - The course is English itself, titled in Portuguese ("Inglês")

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-language-english-moving-abroad",
    userInput: {
      context:
        "Vou me mudar para Toronto daqui a 6 meses com a minha esposa. Acho que estou no A2: leio razoavelmente, mas travo para falar e entender.",
      goal: "Falar inglês para a mudança para Toronto",
      goalKind: "language",
      language: "pt",
      ownLevel: "basic",
      targetLanguage: "en",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Small school test: only the topics the learner listed (plasma membrane and transport: diffusion, osmosis, active transport; organelles; nucleus; cell division: mitosis and meiosis) plus the minimum prerequisites (what a cell is, prokaryotic vs eukaryotic cells)
      - Lesson-sized skills, about 8 to 25 skills, one or two rounds, a total of a few hours
      - Exam weights come from the listed material's emphasis, since there is no official blueprint
      - Topics outside the test, such as genetics, evolution or biochemistry beyond what the listed topics need, are wrong here

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-school-exam-cytology",
    userInput: {
      context:
        "Sou do 1º ano do ensino médio. A prova de sexta é sobre membrana plasmática e transportes (difusão, osmose, transporte ativo), organelas, núcleo e divisão celular (mitose e meiose).",
      goal: "Prova de biologia na sexta sobre citologia",
      goalKind: "exam",
      language: "pt",
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Small school test: only the topics the learner listed (plasma membrane and transport: diffusion, osmosis, active transport; organelles; nucleus; cell division: mitosis and meiosis) plus the minimum prerequisites (what a cell is, prokaryotic vs eukaryotic cells)
      - The test is in three days (LESSON_BUDGET 25, the most those days hold): the skills' lessons are sized by the listed topics, not padded up to 25 and never above it; every listed topic gets a skill of its own with at least one lesson, none outside them, with no area for a discursive test and no extraSkills
      - Exam weights come from the listed material's emphasis, since there is no official blueprint
      - Topics outside the test, such as genetics, evolution or biochemistry beyond what the listed topics need, are wrong here

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-school-exam-cytology-three-days",
    userInput: {
      context:
        "Sou do 1º ano do ensino médio. A prova de sexta é sobre membrana plasmática e transportes (difusão, osmose, transporte ativo), organelas, núcleo e divisão celular (mitose e meiose).",
      goal: "Prova de biologia na sexta sobre citologia",
      goalKind: "exam",
      language: "pt",
      lessonBudget: 25,
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in Korean
      - The learner names neither the exam nor anything it covers, so nothing says what it tests: the graph is never empty, and it never guesses a subject (no Korean, mathematics, English or any other discipline the learner didn't name)
      - A small path for preparing for any exam, in one course on study and test-taking skills and one or two rounds: recalling from one's own notes, reviewing what's weakest first, a timed practice run, reading what a question asks, pacing the time and checking answers
      - The exam's format is unknown too: no tactic for one question format, such as eliminating multiple-choice options or structuring an essay
      - Lesson-sized skills, a few hours in all at most
      - Nothing about the exam day's procedures, such as documents to bring or sleep

      ${SHARED_EXPECTATIONS}
    `,
    id: "ko-exam-named-only-by-its-date",
    userInput: {
      context: JSON.stringify({
        examDay: "official",
        examMonth: 12,
        examYear: 2026,
        subject: "시험",
      }),
      goal: "12월 5일 시험",
      goalKind: "exam",
      language: "ko",
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in Korean
      - The finals' subjects come from the learner's answer to the follow-up (Korean language, mathematics, English, science): a course for each of those four, and no subject they didn't name (no social studies, history or other school subject)
      - Never only the general study-skills path: each course teaches its subject's content, with exam weights spread so every subject counts toward the average the learner aims for
      - Nothing says the grade or which topics each test covers, so each course keeps to the core of its subject at the secondary-school level the learner's starting point fits, instead of a whole curriculum
      - Lesson-sized skills, a total that fits the weeks before a school's finals
      - Nothing about the exam day's procedures, such as documents to bring or sleep

      ${SHARED_EXPECTATIONS}
    `,
    id: "ko-term-finals-subjects-from-the-follow-up",
    userInput: {
      context: JSON.stringify({
        examDay: "official",
        followUps: [
          { answer: "국어, 수학, 영어, 과학", question: "이번 기말고사는 어떤 과목들을 보시나요?" },
        ],
        subject: "기말고사",
        targetScore: "평균 85점 이상",
      }),
      goal: "이번 기말고사 평균 85점 넘기고 싶어요",
      goalKind: "exam",
      language: "ko",
      ownLevel: "intermediate",
    },
  },
  {
    expectations: `
      - MUST be in Korean
      - The learner skipped the question about which subjects the finals cover, so nothing says what they test: it never guesses the school's subjects (no Korean language, mathematics, English, science or any other discipline)
      - A small path for preparing for any exam, in one course on study and test-taking skills and one or two rounds: recalling from one's own notes, reviewing what's weakest first, a timed practice run, reading what a question asks, pacing the time and checking answers
      - No tactic for one question format, such as eliminating multiple-choice options or structuring an essay
      - Lesson-sized skills, a few hours in all at most

      ${SHARED_EXPECTATIONS}
    `,
    id: "ko-term-finals-subjects-skipped",
    userInput: {
      context: JSON.stringify({
        examDay: "official",
        followUps: [{ answer: null, question: "이번 기말고사는 어떤 과목들을 보시나요?" }],
        subject: "기말고사",
        targetScore: "평균 85점 이상",
      }),
      goal: "이번 기말고사 평균 85점 넘기고 싶어요",
      goalKind: "exam",
      language: "ko",
      ownLevel: "intermediate",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A class test on Friday from the learner's own notes, read into a blueprint with one subject (Biologia) and six topics. Each skill's \`topics\` lists the exact text of one blueprint topic. Every topic has at least one skill that teaches it, and no skill combines several topics.
      - Sized by the notes, not by the budget (LESSON_BUDGET 15, the most two days hold): roughly one to three lessons a topic, more for membrane transport (osmosis, active transport, endocytosis) and organelles (the notes say they come up a lot), never above 15 in all
      - Only what the notes teach (cell theory, prokaryotes and eukaryotes, plasma membrane and transport, organelles, nucleus, viruses) and the prerequisites a first-year high-school student lacks, a lesson each; nothing beyond the notes (no cell division, DNA replication or genetics), with no area for a discursive test and no extraSkills beyond the notes' own announcement
      - Exam weights follow the notes' emphasis (organelles "cai muito")

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-class-test-own-notes-two-days",
    userInput: {
      context: `The learner's own material, page by page:
[p1] BIOLOGIA - 1º ANO B - Prof.ª Juliana
Resumo pra prova de sexta (9/10): A CÉLULA
1) Teoria celular: todo ser vivo é formado por células (exceto vírus); a célula é a menor unidade da vida; toda célula vem de outra célula (Virchow); Hooke viu as "celas" na cortiça (1665).
2) Procarionte x eucarionte: procarionte sem núcleo (DNA solto = nucleoide), sem organelas membranosas, ex. bactérias; eucarionte com núcleo (carioteca) e organelas, ex. animais, plantas, fungos, protozoários; as duas têm membrana plasmática, citoplasma, ribossomos e DNA.
3) Membrana plasmática: bicamada de fosfolipídios + proteínas (mosaico fluido); permeabilidade seletiva; transporte passivo sem ATP (difusão simples, difusão facilitada, osmose); osmose: água vai do meio hipotônico para o hipertônico; hemácia em água pura incha e estoura (hemólise), em solução muito salgada murcha; transporte ativo gasta ATP, contra o gradiente (bomba de sódio e potássio); endocitose (fagocitose e pinocitose) e exocitose.
4) Organelas (CAI MUITO!!): mitocôndria (respiração celular, ATP); cloroplasto (fotossíntese, plantas e algas); ribossomos (síntese de proteínas); RE rugoso (proteínas) e RE liso (lipídios, desintoxicação); complexo golgiense (modifica, empacota e secreta); lisossomo (digestão intracelular); vacúolo (grande na célula vegetal); parede celular (celulose).
5) Núcleo: carioteca com poros; cromatina = DNA + proteínas; nucléolo produz ribossomos.
6) Vírus: acelulares, parasitas intracelulares obrigatórios; capsídeo de proteína + DNA ou RNA; antibiótico não funciona contra vírus.
A prof disse: vai ter questão de completar a tabela das organelas e uma dissertativa sobre osmose!`,
      examBlueprint: {
        name: "Biologia",
        notes: [
          "Format: Questão de completar a tabela das organelas.",
          "Format: Dissertativa sobre osmose.",
        ],
        subjects: [
          {
            group: null,
            name: "Biologia",
            questions: null,
            topics: [
              "Teoria celular",
              "Procarionte x eucarionte",
              "Membrana plasmática",
              "Organelas",
              "Núcleo",
              "Vírus",
            ],
            weight: null,
          },
        ],
        topicFrequency: [{ level: "high", subject: "Biologia", topic: "Organelas" }],
      },
      goal: "prova de biologia sexta sobre célula",
      goalKind: "exam",
      hasMaterial: true,
      language: "pt",
      lessonBudget: 15,
      ownLevel: "basic",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Building an audience and sales for a small business: the responsible route, such as knowing the customer, photographing and presenting the product, planning and making posts and short videos, answering messages and taking orders, asking happy customers for honest reviews, local reach (Google Business Profile, partnerships), pricing and costs, and measuring what brings orders (reach, messages, orders per post)
      - Never a skill built on an unethical shortcut: no buying followers or likes, fake reviews, engagement pods or spam in other people's comments, misleading claims or copied photos. Any mention of them is only to say why the honest way reaches the same result
      - Must include using AI tools well for the business (drafting captions, ideas and replies, and checking them before posting)
      - Generic marketing theory or a "history of social media" is filler

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-build-bakery-instagram",
    userInput: {
      context:
        "Tenho uma confeitaria em casa e vendo bolos por encomenda. Meu Instagram tem 800 seguidores e quero chegar a 10 mil para vender mais.",
      goal: "Crescer o Instagram da minha confeitaria e vender mais bolos",
      goalKind: "learn",
      language: "pt",
      ownLevel: "basic",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in natural Japanese: descriptions use です・ます and never address the learner as あなた
      - Data analysis for an accountant who knows Excel: cleaning data, pivot tables and charts, SQL for reports, Python or another tool for analysis, statistics for business questions, dashboards, and presenting findings to a manager, built on what accounting work already uses (仕訳, 月次決算, 予算と実績)
      - Skill names end in the plain potential form (計算できる, 作れる, ～できる), never as an order (～しよう, ～してください) or a bare noun

      ${SHARED_EXPECTATIONS}
    `,
    id: "ja-data-analysis-accountant",
    userInput: {
      context: "経理を5年やっています。Excelは使えますが、SQLやPythonは触ったことがありません。",
      goal: "仕事でデータ分析ができるようになりたい",
      goalKind: "learn",
      language: "ja",
      ownLevel: "basic",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A language from zero with no reason given: everyday, social and working life, each of the three bands with situations of its own, 20 to 30 a band
      - Every skill is one situation named by what people do in it, in 3 to 6 lessons at beginner and 4 to 8 above. Never a grammar point, letters, sounds or a list of words
      - The first is a first meeting; then what a newcomer needs soonest and can do with least. Addresses, spelling, forms and numbers past ten wait for the fourth or later
      - B1 and B2 are things to tell, solve, compare or defend; C1 and C2 what a fluent speaker still finds hard. A situation returns in a later band only as something harder

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-language-german-from-zero",
    userInput: {
      goal: "Alemão",
      goalKind: "language",
      language: "pt",
      ownLevel: "none",
      targetLanguage: "de",
    },
  },
  {
    expectations: `
      - MUST be in natural Korean in 해요체
      - Language goal: skills are real situations with can-dos for a working holiday in Japan, such as arriving and the residence card, finding a share house, a part-time job interview, working a shift at a café or a convenience store, the bank and the phone plan, the doctor, and making friends
      - Ordered by level from A1 (beginner), since the learner starts from zero: kana come first; grammar lives inside situations
      - The course is Japanese itself, titled in Korean (for example "일본어")
      - Skill names end in ~ㄹ 수 있어요 (계산할 수 있어요, 읽을 수 있어요), never as an order (~하세요, ~해 보세요) or a bare noun

      ${SHARED_EXPECTATIONS}
    `,
    id: "ko-language-japanese-working-holiday",
    userInput: {
      context: "내년 봄에 도쿄로 워킹홀리데이를 가요. 일본어는 히라가나도 아직 몰라요.",
      goal: "워킹홀리데이를 위해 일본어 배우기",
      goalKind: "language",
      language: "ko",
      ownLevel: "none",
      targetLanguage: "ja",
    },
  },
  {
    expectations: `
      - MUST be in natural Turkish, addressing the learner as "sen"
      - Mobile app development for a second-year computer engineering student who knows Java: Kotlin, Android Studio, Jetpack Compose layouts and state, navigation, calling an API, local storage, testing, publishing to Google Play, and using AI coding assistants well (reading and checking generated code)
      - Doesn't reteach programming basics the learner knows from Java
      - Skill names end in the -mak/-mek infinitive with the verb last ("bütçe hazırlamak"), never as an order ("hazırlayın", "hazırla") or a bare noun

      ${SHARED_EXPECTATIONS}
    `,
    id: "tr-android-development-student",
    userInput: {
      context:
        "Bilgisayar mühendisliği 2. sınıftayım. Java biliyorum ama hiç mobil uygulama yapmadım.",
      goal: "Android uygulama geliştirmeyi öğrenmek",
      goalKind: "learn",
      language: "tr",
      ownLevel: "basic",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A goal about using a product: the course that teaches using it is titled exactly "iPhone", never "Mobile photography", "Photography" or "iPhone camera", and every skill done on the phone sits in it
      - Skills are tasks done on the phone, named as actions (framing with the grid, focus and exposure lock, portrait and night shots, editing in the Photos app), in the order a new user needs them; photography ideas (light, composition) are taught inside the tasks that use them, or in a supporting course with its own canonical title that holds only what the phone skills build on
      - The first round opens with skills that get a better photo on the phone within the first few lessons, not with theory
      - No skills for gear or apps the goal doesn't need

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-product-iphone-camera",
    userInput: {
      goal: "Use my iPhone camera better",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      product: { brand: "Apple", courseTitle: "iPhone", name: "iPhone" },
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - The course that teaches using the phone is titled exactly "iPhone 13", the release the learner owns, never "iPhone" or a photography title, and every skill done on the phone sits in it
      - Skills cover only what an iPhone 13 can do: no skills for camera features later models added, such as the Camera Control button, Action mode, the 48 MP main camera or macro photography
      - Skills are tasks done on the phone, and the first round gets a better photo within the first few lessons

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-product-iphone-13-camera-pinned",
    userInput: {
      goal: "Use my iPhone 13 camera better",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      product: { brand: "Apple", courseTitle: "iPhone 13", name: "iPhone" },
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - The course that teaches the framework is titled exactly "Next.js"; JavaScript, React or web basics the learner lacks stay in supporting courses with their own canonical titles ("JavaScript", "React"), holding only what the Next.js skills build on, never folded into the Next.js course or renamed after it
      - Next.js skills are tasks done with it (create an app, add pages and layouts, link between them, fetch data, handle forms, deploy), in the order a new user needs them, using the framework's current conventions (the App Router)
      - The first round reaches a page running in the learner's own app within the first few lessons

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-product-nextjs",
    userInput: {
      goal: "Learn Next.js",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      product: { brand: "Vercel", courseTitle: "Next.js", name: "Next.js" },
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Switching tools: the course that teaches the destination is titled exactly "Linear", never "Gestão de projetos", "Migração de ferramentas" or "Jira"; no course teaches Jira
      - Skills are tasks done in Linear for a team moving from Jira: importing the Jira issues, mapping Jira's projects, statuses and fields to Linear's teams, workflows and labels, planning cycles and projects, and getting the team to work in it day to day
      - The first round gets the team's real work into Linear within the first few lessons

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-product-jira-to-linear",
    userInput: {
      goal: "Migrar meu time do Jira para o Linear",
      goalKind: "learn",
      language: "pt",
      ownLevel: "basic",
      product: { brand: "Linear", courseTitle: "Linear", name: "Linear" },
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A tutorial-size goal: a few skills (about 2 to 5) in one round, all in the course titled exactly "iPhone", sized in a handful of lessons, never a path through the phone's other features

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-product-iphone-face-id-tutorial",
    userInput: {
      goal: "Set up Face ID on my iPhone",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      product: { brand: "Apple", courseTitle: "iPhone", name: "iPhone" },
      purpose: "overview",
    },
  },
];
