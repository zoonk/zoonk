import { type TestCase } from "@/lib/types";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const OCCASION_EXPECTATIONS = `
  - The goal is bounded by an occasion, not a field: the path is what that occasion asks of the learner, and the learner works on it in their first few lessons, never after weeks of the field's general foundations
  - The occasion's whole is practiced along the path, not only at its end: skills that rehearse it the way it happens are outcome skills
  - No portfolio, résumé, job search, networking or career-change content, and no survey of the field the occasion belongs to
  - The first phase is the occasion's core, small enough to finish in the first sets of lessons
  - Skill names are actions worded in the form that language's course pages use, named generically so other courses could reuse them
  - Exam weights are null
  - Don't evaluate JSON formatting
`;

/** "Networking" alone is also what a support engineer troubleshoots. */
const ENGLISH_CAREER_TERMS = [
  "portfolio*",
  "resume",
  "resumes",
  "job search*",
  "professional networking",
  "career networking",
  "networking event*",
  "networking with recruiter*",
  "networking with hiring manager*",
  "network with recruiter*",
  "linkedin",
];

/**
 * "Resume" is Portuguese for "summarizes". A bare "currículo" or "portfólio" is also what a school
 * teaches or someone invests in, so only the interview case bans those.
 */
const PORTUGUESE_CAREER_TERMS = [
  "curriculo profissional",
  "escrever um curriculo",
  "fazer um curriculo",
  "enviar curriculo*",
  "enviar o curriculo",
  "seu curriculo",
  "curriculo para vaga*",
  "portfolio profissional",
  "networking",
  "linkedin",
  "busca de vaga*",
  "busca de emprego*",
];

/** An interview, a competition or teaching others bounds a learn goal to what that occasion asks. */
export const OCCASION_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations: `
      - MUST be in US English
      - Preparing for technical support engineer interviews at a software company: troubleshooting a customer's reported problem, reading logs and error messages, reproducing an issue, writing a clear reply to a frustrated customer, escalating to engineering with a good bug report, and answering the behavioral and scenario questions such interviews ask
      - Opens on working a support case (diagnosing what a customer reports and answering them), never on how the web or HTTP works in general; the technical knowledge comes only where a case needs it
      ${OCCASION_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [["ticket", "customer", "troubleshoot", "diagnos", "support case", "issue"]],
        withinLessons: 6,
      },
      maxHours: 25,
      maxPhaseOneLessons: 24,
      noSkillTerms: ENGLISH_CAREER_TERMS,
    },
    id: "en-occasion-support-engineer-interview",
    userInput: {
      breadth: "bounded",
      goal: "Prepare for technical support engineer interviews",
      goalKind: "learn",
      language: "en",
      ownLevel: "basic",
      purpose: "interview",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Preparing for data analyst interviews for a learner with an intermediate level: the SQL questions, the business case and metrics questions, reading a chart or an A/B test result, and explaining an analysis out loud, the way such interviews ask them
      - Opens on an interview-style task (a SQL question or a metrics case), never on what data analysis is or a statistics course from zero
      ${OCCASION_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["sql", "consulta", "caso", "metrica", "indicador"]], withinLessons: 6 },
      maxHours: 25,
      maxPhaseOneLessons: 24,
      noSkillTerms: [...PORTUGUESE_CAREER_TERMS, "curriculo*", "portfolio*"],
    },
    id: "pt-occasion-data-analyst-interview",
    userInput: {
      breadth: "bounded",
      goal: "Preparar para entrevistas de analista de dados",
      goalKind: "learn",
      language: "pt",
      ownLevel: "intermediate",
      purpose: "interview",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Teaching financial literacy to teenagers: the ideas they need (budgeting an allowance, saving, interest and debt, comparing prices, scams) at their depth, and how to teach each one to them (examples from a teenager's life, the misconceptions they bring, activities and quick checks)
      - Opens on a first idea the teenagers need, taught together with how to explain it to them, never on economics theory or the history of money
      ${OCCASION_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [["orcamento", "mesada", "poupar", "juros", "dinheiro", "gasto"]],
        withinLessons: 6,
      },
      maxHours: 25,
      maxPhaseOneLessons: 24,
      noSkillTerms: PORTUGUESE_CAREER_TERMS,
    },
    id: "pt-occasion-teaching-financial-literacy",
    userInput: {
      breadth: "bounded",
      goal: "Ensinar educação financeira para adolescentes",
      goalKind: "learn",
      language: "pt",
      ownLevel: "basic",
      purpose: "teaching",
    },
  },
];
