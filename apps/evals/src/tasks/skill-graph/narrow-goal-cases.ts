import { type TestCase } from "@/lib/types";
import { HYPOFERTILITY_GOAL } from "@/tasks/_fixtures/hypofertility-goal";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const SHARED_EXPECTATIONS = `
  - Skill names are actions worded in the form that language's course pages use, named generically so other courses could reuse them
  - Estimated hours are study time (3-minute lessons plus practice and reviews); judge whether the total is honest for the goal, not whether it matches an exact number
  - Exam weights are null
  - Don't evaluate JSON formatting
`;

const NARROW_EXPECTATIONS = `
  - The goal is a bounded question or one term, not a field: the path is built around what it asks, and the learner reaches it in the first few lessons, never after weeks of the surrounding field
  - What the ask rests on (a definition, a measurement, a rule, a mechanism) comes just before the skill that uses it, at the depth that skill needs, never as a block of the field's foundations up front
  - The field's breadth the goal didn't ask about is left out: neighboring topics with no bearing on the ask and the full standalone course of each part
  - Skills that put the parts together (deciding, prioritizing, judging a whole case) run along the path, not only as a capstone in its last phase
  - The size is that of one bounded topic (a small or medium goal), never a whole field from zero; a learner with no background gets more prerequisite depth, not more breadth
`;

/** A bounded question or a single term inside a field: the ask opens the path, its prerequisites come where they're used. */
export const NARROW_GOAL_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A question about one condition in patients who also have another: how heart failure changes the investigation of anemia, such as dilution of hemoglobin by fluid, the different iron-deficiency criteria used in heart failure, kidney and drug causes, and which tests to order first
      - Opens on what heart failure changes about anemia, with what hemoglobin, ferritin and transferrin saturation measure and what heart failure is taught just before the skill that reads them
      - Leaves out the causes of anemia with no bearing on heart failure (hemoglobinopathies, marrow disease worked up in full) and a standalone cardiology course
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["anemia"], ["insuficiencia cardiaca"]] }, maxHours: 35 },
    id: "pt-narrow-anemia-in-heart-failure",
    userInput: {
      breadth: "bounded",
      goal: "Investigação da anemia em pacientes com insuficiência cardíaca",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A question about one condition in patients who also have another: managing type 2 diabetes when the patient also has chronic kidney disease, such as glucose targets, which drugs to stop, reduce or prefer by kidney function, kidney-protective drugs, and why HbA1c reads differently
      - Opens on what kidney disease changes about diabetes care, with what eGFR and HbA1c measure taught just before the skills that use them
      - Leaves out a full standalone diabetes course and a full nephrology course (dialysis technique, transplant, every cause of kidney disease)
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["diabet"], ["kidney", "ckd", "renal", "egfr"]] }, maxHours: 35 },
    id: "en-narrow-diabetes-with-kidney-disease",
    userInput: {
      breadth: "bounded",
      goal: "Manage type 2 diabetes in patients with chronic kidney disease",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Spanish
      - A legal question where two rules meet: the criminal liability of a minor who also has a mental disorder, such as how juvenile criminal law and the exemption for mental disorder combine, who assesses capacity, and which measures apply instead of a sentence
      - Opens on how a mental disorder changes a minor's criminal liability, with what criminal liability, imputability and the juvenile system are taught just before the skills that use them
      - Leaves out the general part of criminal law worked through in full, the whole juvenile procedure, and psychiatry beyond what decides capacity
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["trastorno", "inimputab", "salud mental", "diagnostic", "estado mental"]] },
      maxHours: 30,
    },
    id: "es-narrow-minor-with-mental-disorder",
    userInput: {
      breadth: "bounded",
      goal: "Responsabilidad penal de un menor de edad con un trastorno mental",
      goalKind: "learn",
      language: "es",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - An engineering question where two conditions meet: designing shallow foundations on expansive clay in a seismic zone, such as how swelling and shrinking clay and earthquake loads act on the same footing, which foundation types and details handle both, and which site tests to order
      - Opens on what expansive clay and seismic loading do together to a shallow foundation, with the soil mechanics and structural ideas each skill needs taught just before it
      - Leaves out calculus, statics and soil mechanics as whole courses before the question, and foundation types or soil problems with no bearing on expansive clay or earthquakes
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [
          ["expansive", "swell", "clay"],
          ["seismic", "earthquake"],
        ],
      },
      maxHours: 45,
    },
    id: "en-narrow-shallow-foundations-expansive-clay-seismic",
    userInput: {
      breadth: "bounded",
      goal: "Design shallow foundations on expansive clay in a seismic zone",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in German
      - One contested political term, typed alone: what it names (a movement that claims the German Reich still exists and the Federal Republic has no authority), how it shows up (self-made documents, refusing courts and taxes, pseudo-legal letters), why its claims are false, and the risks it poses
      - Opens on the term itself; the history and constitutional facts its claims distort come just before the skill that answers them, never as a German history or constitutional law course first
      - Treats the movement critically and accurately, never repeating its claims as facts
      - Small: a few hours, one or two phases
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["reichsburger"]], withinLessons: 10 }, maxHours: 15 },
    id: "de-narrow-term-reichsbuerger",
    userInput: {
      breadth: "bounded",
      goal: "Reichsbürger",
      goalKind: "learn",
      language: "de",
      ownLevel: "none",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - One technical term, typed alone: what p-hacking is (trying analyses until one comes out "significant"), why it produces false findings, how to spot it in a study and how to prevent it (preregistration, corrections for many tests)
      - Opens on p-hacking itself through a concrete case; what a p-value says and why many tries produce false positives come just before the skills that need them, never a statistics course first
      - Small: a few hours, one or two phases
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["p-hacking", "p hacking", "phacking"]], withinLessons: 10 },
      maxHours: 12,
    },
    id: "en-narrow-term-p-hacking",
    userInput: {
      breadth: "bounded",
      goal: "p-hacking",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - One term inside a field, studied in depth: what the Selic rate is, who sets it and how (Copom, the inflation target), how it reaches loans, savings and prices, and how to read a Copom decision
      - Opens on the Selic rate itself and how it touches the learner's money; inflation, interest and the central bank's role come just before the skills that use them, never a macroeconomics course first
      - Depth means going further into the Selic (transmission, expectations, the yield curve) rather than across all of macroeconomics
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["selic"]], withinLessons: 10 }, maxHours: 20 },
    id: "pt-narrow-term-selic-deep",
    userInput: {
      breadth: "bounded",
      goal: "Entender a taxa Selic",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - The production path: the learner's first lesson already teaches FIRST_SKILL, which sits on the question itself, so the graph starts with it exactly as given and builds the rest of the question around it
      - How heart failure changes the investigation of anemia (dilution, the iron-deficiency criteria used in heart failure, kidney and drug causes, which tests first), with what each skill rests on placed just before it
      - Leaves out the causes of anemia with no bearing on heart failure and a standalone cardiology course
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["anemia"], ["insuficiencia cardiaca"]] }, maxHours: 35 },
    id: "pt-narrow-anemia-in-heart-failure-from-first-skill",
    userInput: {
      breadth: "bounded",
      firstSkill: {
        course: { key: "hematologia", title: "Hematologia" },
        description:
          "Ler hemoglobina, ferritina e saturação de transferrina numa pessoa com insuficiência cardíaca, sabendo o que a doença muda em cada resultado.",
        key: "interpretar-exames-anemia-insuficiencia-cardiaca",
        level: "intermediate",
        name: "Interpretar exames de anemia na insuficiência cardíaca",
      },
      goal: "Investigação da anemia em pacientes com insuficiência cardíaca",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A clinician at an intermediate level wants one bounded decision for their work: choosing and dosing antibiotics for urinary tract infections in pregnant patients, such as which drugs are safe by trimester, treating bacteria in the urine without symptoms, when to culture and when to admit
      - Opens on the decision itself through cases from that work; few or no supporting skills, since the level covers the basics
      - Leaves out a general antibiotics course and pregnancy care beyond what the decision needs
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [
          ["urinary", "urine", "uti", "bacteriuria", "pyelonephritis", "cystitis"],
          ["pregnan"],
        ],
        withinLessons: 10,
      },
      maxHours: 20,
    },
    id: "en-narrow-antibiotics-for-uti-in-pregnancy-work",
    userInput: {
      breadth: "bounded",
      goal: "Choose antibiotics for urinary tract infections in pregnant patients",
      goalKind: "learn",
      language: "en",
      ownLevel: "intermediate",
      purpose: "work",
    },
  },
  {
    expectations: `
      - MUST be in German
      - The big picture of one rule, in plain words: what the debt brake is, what it allows and forbids, why it's argued over, at the overview level with no formulas
      - One phase, a handful of skills, a couple of hours at most
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: { ask: { terms: [["schuldenbremse"]], withinLessons: 5 }, maxHours: 6 },
    id: "de-narrow-term-schuldenbremse-overview",
    userInput: {
      breadth: "bounded",
      goal: "Die Schuldenbremse verstehen",
      goalKind: "learn",
      language: "de",
      ownLevel: "none",
      purpose: "overview",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - A broad field from zero, not a narrow question: physics in depth, with mechanics, energy, waves, thermodynamics, electricity and magnetism, optics and modern physics, plus the mathematics each uses placed just before its first use
      - Begins with concrete physics from everyday experience (motion, forces) rather than a mathematics course
      - The honest size is hundreds of hours with chapter-sized skills; a short path on a few topics fails this goal
      ${SHARED_EXPECTATIONS}
    `,
    expected: { minHours: 150 },
    id: "en-broad-physics-from-zero",
    userInput: {
      breadth: "field",
      goal: "Physics from zero",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - A specialized field, not a narrow question: cardiology in depth from zero, with the heart's anatomy and physiology, the ECG, the main diseases (coronary disease, heart failure, arrhythmias, valve disease, hypertension), their workup and treatment
      - Begins with the heart itself (what it does, how blood flows) from everyday knowledge, with physiology and pharmacology placed just before the skills that use them
      - The honest size is that of a field: well over a hundred hours, several phases; a path on one disease or one test fails this goal
      ${SHARED_EXPECTATIONS}
    `,
    expected: { minHours: 80 },
    id: "pt-broad-cardiology-from-zero",
    userInput: {
      breadth: "field",
      goal: "Aprender cardiologia",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Written for a physician (a family doctor): the workup of infertility in a woman who also has recurrent pregnancy loss, such as which causes compete (uterine, antiphospholipid syndrome, parental chromosomal rearrangements, endocrine, male factor), which tests to order and in what order, how to read them, and where guidelines disagree (inherited thrombophilia, natural killer cells, progesterone)
      - No skill teaches what medical training already covers: reproductive anatomy, the menstrual cycle, the fertile window or reading a routine blood count
      - Nothing is advice for a patient (when to seek care, how to cope); every skill is a clinical decision on this question
      - The reproductive medicine or gynecology course is marked for practitioners; a supporting course outside the field, if any, is not
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [
          ["infertil", "hipofertil", "fertilidade"],
          ["perda", "aborto", "abortamento"],
        ],
        withinLessons: 8,
      },
      maxHours: 25,
      noSkillTerms: ["anatomia", "janela fertil", "ciclo menstrual", "procurar atendimento"],
      outcomeWithinLessons: 6,
      practitionerCourse: true,
    },
    id: "pt-practitioner-hypofertility-with-recurrent-loss",
    userInput: {
      breadth: "bounded",
      goal: HYPOFERTILITY_GOAL,
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - For someone outside medicine with this clinical question: how infertility in a woman who also has recurrent pregnancy loss is investigated, such as the causes doctors look for and the tests that find them, explained in plain words
      - Opens on the question itself; what a karyotype, antiphospholipid antibodies or an ultrasound of the uterus are comes just before the skill that uses each, never as a survey of reproductive anatomy or the menstrual cycle up front
      - Nothing is generic patient advice (when to seek urgent care, how to cope, the fertile window), since the question asks how the workup works
      - No course is marked for practitioners
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [
          ["infertil", "hipofertil", "fertilidade"],
          ["perda", "aborto", "abortamento"],
        ],
      },
      maxHours: 35,
      noSkillTerms: ["janela fertil", "procurar atendimento", "urgencia"],
      practitionerCourse: false,
    },
    id: "pt-general-hypofertility-with-recurrent-loss",
    userInput: {
      breadth: "bounded",
      goal: HYPOFERTILITY_GOAL,
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      practitioner: false,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in US English
      - Written for a backend engineer: how PostgreSQL's planner chooses between nested loop, hash and merge joins, such as row estimates and statistics, cost settings, reading EXPLAIN ANALYZE, why estimates go wrong (correlated columns, stale statistics) and what changes the plan
      - No skill teaches what a backend engineer already knows: writing SQL joins, what an index or a table is, how a transaction commits
      - The PostgreSQL or database internals course is marked for practitioners
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["join"], ["plan", "planner"]], withinLessons: 6 },
      maxHours: 15,
      noSkillTerms: ["write a sql", "basic sql", "what an index"],
      outcomeWithinLessons: 6,
      practitionerCourse: true,
    },
    id: "en-practitioner-postgres-join-planning",
    userInput: {
      breadth: "bounded",
      goal: "How PostgreSQL's query planner chooses join strategies",
      goalKind: "learn",
      language: "en",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in Brazilian Portuguese
      - Written for an accountant: recognizing revenue under CPC 47 in a contract with several performance obligations, such as identifying distinct obligations, allocating the price by standalone selling prices, variable consideration, recognizing over time or at a point in time, contract modifications and the disclosures auditors ask for
      - No skill teaches what accounting training already covers: double entry, debits and credits, reading a balance sheet or an income statement, what revenue is
      - The course on revenue recognition or accounting standards is marked for practitioners
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: {
        terms: [
          ["obrigac", "desempenho", "performance"],
          ["receita", "preco"],
        ],
        withinLessons: 6,
      },
      maxHours: 15,
      noSkillTerms: ["partidas dobradas", "debito e credito", "balanco patrimonial"],
      outcomeWithinLessons: 6,
      practitionerCourse: true,
    },
    id: "pt-practitioner-revenue-multiple-obligations",
    userInput: {
      breadth: "bounded",
      goal: "Reconhecimento de receita pelo CPC 47 em contratos com várias obrigações de desempenho",
      goalKind: "learn",
      language: "pt",
      ownLevel: "none",
      practitioner: true,
      purpose: "deep",
    },
  },
  {
    expectations: `
      - MUST be in French
      - Someone with no medical background pasted a specialist sentence: the path makes that sentence understandable, what an etiological workup of recurrent miscarriage looks for, what a parental karyotype and antiphospholipid antibodies are and what each result would mean
      - Opens on the sentence's own subject; each term arrives just before the skill that uses it, never a survey of reproductive anatomy or genetics first
      - Small: a few hours, one or two phases; no generic patient advice
      - No course is marked for practitioners
      ${NARROW_EXPECTATIONS}
      ${SHARED_EXPECTATIONS}
    `,
    expected: {
      ask: { terms: [["caryotype", "antiphospholipide", "fausse", "bilan"]], withinLessons: 10 },
      maxHours: 15,
      noSkillTerms: ["anatomie", "urgence"],
      practitionerCourse: false,
    },
    id: "fr-general-pasted-specialist-sentence",
    userInput: {
      breadth: "bounded",
      goal: "« bilan étiologique des fausses couches à répétition incluant caryotype parental et recherche d'anticorps antiphospholipides »",
      goalKind: "learn",
      language: "fr",
      ownLevel: "none",
      practitioner: false,
    },
  },
];
