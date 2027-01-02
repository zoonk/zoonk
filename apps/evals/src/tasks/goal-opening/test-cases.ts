import { type TestCase } from "@/lib/types";
import { HYPOFERTILITY_GOAL } from "@/tasks/_fixtures/hypofertility-goal";
import { type GoalOpeningParams } from "@zoonk/ai/tasks/curriculum/goal-opening";
import { type CourseLevel } from "@zoonk/db";

const SHARED_EXPECTATIONS = `
  - The output is one skill (the learner's first), the shared course that teaches it, and that skill's first chapter, with its lessons
  - The skill is where the whole path starts: it builds on nothing the path teaches, starts at the goal's own subject and is pitched at OWN_LEVEL and PURPOSE, never an introduction, overview of the field, history or "why it matters"
  - The course has the canonical title a catalog would use, never a title about this learner
  - The chapter teaches that skill at its level band, its first lesson starts on a concrete idea of the subject, every lesson is one idea of 2 to 5 minutes, and no two lessons teach the same thing
  - The skill's name, the objectives, the can-do lines and each lesson's skills are actions in the language's usual form, never orders to the learner; chapter and lesson titles are the canonical, searchable names of their topics, as a course outline names them
  - Don't evaluate JSON formatting
`;

const LANGUAGE_EXPECTATIONS = `
  - The output is one skill (the learner's first situation), the course that teaches the language, and that situation's chapter, with its lessons
  - The skill is a real situation the learner carries out speaking with someone, the first one of the band, worded as a can-do, and shared by every learner of the language: never a grammar point, the alphabet, pronunciation, a list of words, an introduction to the language or culture, and never the learner's own reason, job or country
  - The skill's name says what the learner does, never the language ("Greet someone and introduce yourself", never "in Czech")
  - The course is titled with the language's own name in the learner's language, with no variety, country or purpose in the title
  - The chapter's first lesson starts on the first thing said in the situation, never on the alphabet, the sounds of the language or a survey of the chapter; every lesson is one part of the situation of 2 to 5 minutes, and its last, marked \`scene\`, plays the whole of it with nothing new. No two others teach the same thing
  - Where the script is new to the learner, one lesson marked \`reading\` comes just before the scene
  - Every title, description, objective and can-do line is in the learner's language; words of the language being learned appear only as examples
  - Don't evaluate JSON formatting
`;

export type GoalOpeningExpected = {
  /** The highest band the first skill may sit in. */
  maxLevel?: CourseLevel;
  /**
   * The first skill holds a term of `terms`, what the goal asks, and neither it nor its first three
   * lessons hold a term of `none`, such as a field's generic basics.
   */
  firstLessons?: { none?: string[]; terms: string[] };
};

const OCCASION_EXPECTATIONS = `
  - The goal is bounded by an occasion: the first skill is a first real piece of what that occasion asks of the learner, never the general basics of the field it belongs to, a portfolio or career advice
`;

export const TEST_CASES: TestCase<GoalOpeningExpected, GoalOpeningParams>[] = [
  {
    expectations: `
      - MUST be in US English
      - A curious adult with no background wants the big picture: the overview level, plain words, no formulas
      - The first skill is the field's first big idea, such as what a black hole is and how one forms, not a tour of astronomy

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-black-holes-overview",
    userInput: {
      goal: "Understand black holes",
      language: "en",
      ownLevel: "none",
      purpose: "overview",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The learner works in accounting and has a basic level: the first skill is the foundation their daily work builds on, in Brazilian practice (such as the elements of the patrimônio, or recording a lançamento by partidas dobradas in a plano de contas), taught through workplace examples, not a general business overview
      - The course is a catalog subject such as "Contabilidade", never "Contabilidade para o meu trabalho"

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-accounting-for-work",
    userInput: { goal: "Contabilidade", language: "pt", ownLevel: "basic", purpose: "work" },
  },
  {
    expectations: `
      - MUST be in US English
      - A career change into UX design from zero: the first skill is the target role's first hands-on foundation (such as finding a user's problem through an interview), not career advice, a portfolio or the history of design

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-ux-career-change",
    userInput: {
      goal: "Become a UX designer",
      language: "en",
      ownLevel: "none",
      purpose: "careerChange",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A career change into data analysis for a learner who rates themselves advanced: the first skill is the role's first hands-on foundation (such as checking a dataset's quality or querying a table), taught through workplace cases
      - The skill's level is the band that teaches what it is, never the learner's self-rating: a foundation sits in beginner or intermediate, never advanced, since every learner of the course meets it in that band and a placement test skips what this learner knows

      ${SHARED_EXPECTATIONS}
    `,
    expected: { maxLevel: "intermediate" },
    id: "en-data-analyst-career-change-advanced",
    userInput: {
      context: '{"field":"data-analysis"}',
      goal: "Become a data analyst",
      language: "en",
      ownLevel: "advanced",
      purpose: "careerChange",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A bounded question, not a field: how heart failure changes the investigation of anemia. The first skill is already the question's own (such as reading hemoglobin and iron tests in a patient with heart failure), with what it rests on taught inside its lessons, never anemia or heart failure alone, anatomy or blood cells first

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-narrow-anemia-in-heart-failure",
    userInput: {
      breadth: "bounded",
      goal: "Investigação da anemia em pacientes com insuficiência cardíaca",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A bounded question, not a field: managing type 2 diabetes when the patient also has chronic kidney disease. The first skill is already the question's own (such as choosing or adjusting glucose-lowering drugs by kidney function), with what it rests on taught inside its lessons, never diabetes or kidney anatomy alone first

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-narrow-diabetes-with-kidney-disease",
    userInput: {
      breadth: "bounded",
      goal: "Manage type 2 diabetes in patients with chronic kidney disease",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in German
      - One contested political term, typed alone: the first skill teaches the term itself (what the movement claims and how it shows up), treated critically and accurately, never a course on German history or constitutional law first

      ${SHARED_EXPECTATIONS}
    `,
    id: "de-narrow-term-reichsbuerger",
    userInput: { breadth: "bounded", goal: "Reichsbürger", language: "de", ownLevel: "none" },
  },
  {
    expectations: `
      - MUST be in US English
      - One technical term, typed alone: the first skill teaches p-hacking itself through a concrete case, with what a p-value says taught inside its lessons, never a statistics course first

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-narrow-term-p-hacking",
    userInput: { breadth: "bounded", goal: "p-hacking", language: "en", ownLevel: "none" },
  },
  {
    expectations: `
      - MUST be in US English
      - A broad field from zero, not a narrow question: the first skill teaches concrete physics from everyday experience (such as describing motion or forces), not a mathematics course or an overview of physics

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-broad-physics-from-zero",
    userInput: {
      breadth: "field",
      goal: "Physics from zero",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A programming language from zero: the first skill has the learner run a short piece of Python and read what it outputs, with values and types taught inside those lessons or later, never a chapter on number or data types before they've run anything

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-python-from-zero",
    userInput: {
      breadth: "field",
      goal: "Learn Python",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Written for a physician (a family doctor) with a bounded clinical question: the first skill works the whole question through one straightforward case at a doctor's depth, the initial workup of a woman with infertility who also had recurrent pregnancy losses (history, which first tests and in what order, what each result points to), with the deeper parts left for later skills
      - Never one part of the workup alone first (only when to start investigating, only ovulation, only definitions), never anatomy, the menstrual cycle or patient advice

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-practitioner-hypofertility-with-recurrent-loss",
    userInput: {
      breadth: "bounded",
      goal: HYPOFERTILITY_GOAL,
      language: "pt",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Written for a backend engineer: the first skill works the whole question through one straightforward query, reading why the planner picked its join strategy from an EXPLAIN plan (the row estimates and costs behind nested loop, hash and merge), with the deeper parts left for later skills
      - Never one join method alone first, never writing SQL joins or what an index is

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-practitioner-postgres-join-planning",
    userInput: {
      breadth: "bounded",
      goal: "How PostgreSQL's query planner chooses join strategies",
      language: "en",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Written for an accountant: the first skill works the whole question through one straightforward contract under CPC 47 (identifying its distinct obligations, allocating the price and recognizing each one's revenue), with the deeper parts left for later skills
      - Never one step alone first (only identifying the contract, only definitions), never double entry or what revenue is

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-practitioner-revenue-multiple-obligations",
    userInput: {
      breadth: "bounded",
      goal: "Reconhecimento de receita pelo CPC 47 em contratos com várias obrigações de desempenho",
      language: "pt",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Preparing for technical support engineer interviews: the first skill works a support case the way such interviews pose it (diagnosing what a customer reports, asking the right questions, answering them clearly), and its first lessons are support work, never how HTTP, APIs or the web work in general
      ${OCCASION_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      firstLessons: {
        none: ["http request*", "http method*", "status code*", "what is an api", "rest api*"],
        terms: ["customer", "ticket", "troubleshoot", "diagnos", "triage", "issue", "problem"],
      },
    },
    id: "en-occasion-support-engineer-interview",
    userInput: {
      breadth: "bounded",
      goal: "Prepare for technical support engineer interviews",
      language: "en",
      ownLevel: "basic",
      purpose: "interview",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Preparing for data analyst interviews at an intermediate level: the first skill is a kind of question such interviews ask (a SQL question or a metrics case), worked the way the interviewer asks it, never what data analysis is
      ${OCCASION_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      firstLessons: {
        none: ["o que e analise de dados", "o que sao dados"],
        terms: ["sql", "consulta", "metrica", "indicador", "convers", "investig"],
      },
    },
    id: "pt-occasion-data-analyst-interview",
    userInput: {
      breadth: "bounded",
      goal: "Preparar para entrevistas de analista de dados",
      language: "pt",
      ownLevel: "intermediate",
      purpose: "interview",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A beginner's first situation in Czech: a first meeting, such as greeting someone, saying who you are or asking them to repeat

      ${LANGUAGE_EXPECTATIONS}
    `,
    id: "en-language-czech-beginner",
    userInput: {
      courseLevel: "beginner",
      goal: "Czech",
      goalKind: "language",
      language: "en",
      targetLanguage: "cs",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A beginner's first situation in Romanian: a first meeting, such as greeting someone, saying who you are or asking them to repeat
      - The course is titled "Romeno"

      ${LANGUAGE_EXPECTATIONS}
    `,
    id: "pt-language-romanian-beginner",
    userInput: {
      courseLevel: "beginner",
      goal: "Romeno",
      goalKind: "language",
      language: "pt",
      targetLanguage: "ro",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Japanese is written in its own scripts: the first lesson is still a spoken greeting, never kana, kanji or how the writing works
      - Nobody in Japan asks someone they've just met how they are: the lesson that asks a name says you're glad to meet them instead, and says so in its title and can-do in those plain words, never as “acknowledge the meeting” or “respond warmly”, nor with a word missing (“Ask a name and say you're glad to meet”)

      ${LANGUAGE_EXPECTATIONS}
    `,
    id: "en-language-japanese-beginner",
    userInput: {
      courseLevel: "beginner",
      goal: "Japanese",
      goalKind: "language",
      language: "en",
      targetLanguage: "ja",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - An intermediate learner of Finnish (B1): a conversation past the basics, such as telling what happened or explaining a problem, never greetings or introducing yourself

      ${LANGUAGE_EXPECTATIONS}
    `,
    id: "en-language-finnish-intermediate",
    userInput: {
      courseLevel: "intermediate",
      goal: "Finnish",
      goalKind: "language",
      language: "en",
      targetLanguage: "fi",
    },
  },
  {
    expectations: `
      - MUST be in Mexican Spanish
      - An advanced learner of German (C1): holding their own in a discussion, such as giving and defending an opinion, never everyday basics

      ${LANGUAGE_EXPECTATIONS}
    `,
    id: "es-language-german-advanced",
    userInput: {
      courseLevel: "advanced",
      goal: "Alemán",
      goalKind: "language",
      language: "es",
      targetLanguage: "de",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A beginner who has nothing set up: the first lesson needs nothing they don't have or aren't told how to get. It makes its first app in an online editor that opens in the browser, or gets what the app needs (Node.js) and runs the app, and its description says which. A regression to avoid (production, 27 Dec 2026): the first lesson ran Angular's command-line tool, and installing Node.js and using a terminal came much later in the plan

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-angular-from-zero",
    origin: "production",
    userInput: {
      breadth: "field",
      goal: "Learn Angular",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A beginner who has nothing set up: the first lesson's description says how they get what the app runs on (a JDK) or where they make it without installing anything, and no later lesson in the chapter is the one that sets it up

      ${SHARED_EXPECTATIONS}
    `,
    id: "en-product-spring-boot-from-zero",
    origin: "production",
    userInput: {
      breadth: "field",
      goal: "Learn Spring Boot",
      language: "en",
      ownLevel: "none",
      product: { brand: "Broadcom", courseTitle: "Spring Boot", name: "Spring Boot" },
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A beginner who has nothing set up: the first lesson makes a small 3D shape and its description says where, in an online editor that opens in the browser or in a free program it has them get first

      ${SHARED_EXPECTATIONS}
    `,
    id: "pt-3d-modeling-from-zero",
    userInput: {
      breadth: "field",
      goal: "Aprender modelagem 3D",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
];
