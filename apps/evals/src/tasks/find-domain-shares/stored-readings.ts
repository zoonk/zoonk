import { type ExamStructure } from "@zoonk/core/library/exams/blueprint-contract";

type Subject = ExamStructure["subjects"][number];
type Domain = { name: string; topics: string[] };

const SECTIONS = { math: "Math", readingWriting: "Reading and Writing" } as const;

const READING_WRITING: Domain[] = [
  {
    name: "Craft and Structure",
    topics: ["Words in Context", "Text Structure and Purpose", "Cross-Text Connections"],
  },
  {
    name: "Information and Ideas",
    topics: [
      "Central Ideas and Details",
      "Command of Evidence (Textual, Quantitative)",
      "Inferences",
    ],
  },
  { name: "Standard English Conventions", topics: ["Boundaries", "Form, Structure, and Sense"] },
  { name: "Expression of Ideas", topics: ["Rhetorical Synthesis", "Transitions"] },
];

const MATH: Domain[] = [
  {
    name: "Algebra",
    topics: [
      "Linear equations in 1 variable",
      "Linear equations in 2 variables",
      "Linear functions",
      "Systems of 2 linear equations in 2 variables",
      "Linear inequalities in 1 or 2 variables",
    ],
  },
  {
    name: "Advanced Math",
    topics: [
      "Equivalent expressions",
      "Nonlinear equations in 1 variable and systems of equations in 2 variables",
      "Nonlinear functions",
    ],
  },
  {
    name: "Problem-Solving and Data Analysis",
    topics: [
      "Ratios, rates, proportional relationships, and units",
      "Percentages",
      "1-variable data: distributions and measures of center and spread",
      "2-variable data: models and scatterplots",
      "Probability and conditional probability",
      "Inference from sample statistics and margin of error",
      "Evaluating statistical claims: observational studies and experiments",
    ],
  },
  {
    name: "Geometry and Trigonometry",
    topics: [
      "Area and volume",
      "Lines, angles, and triangles, including right triangles and trigonometry",
      "Circles",
    ],
  },
];

const SECTIONS_PASSAGE = "There are 2 sections of the SAT—(1) Reading and Writing and (2) Math.";

const MOCK: NonNullable<ExamStructure["mock"]> = {
  adaptive: false,
  citations: [],
  order: "Reading and Writing, then Math",
  scoring: { description: "", method: "itemResponseTheory" },
  sections: [
    {
      breakAfterMinutes: 10,
      day: 1,
      kind: "objective",
      minutes: 64,
      name: SECTIONS.readingWriting,
      questions: 54,
    },
    { day: 1, kind: "objective", minutes: 70, name: SECTIONS.math, questions: 44 },
  ],
  timeLimitMinutes: 134,
  totalQuestions: null,
};

function toSection({
  domains,
  name,
  questions,
}: {
  domains: Domain[];
  name: string;
  questions: number;
}): Subject {
  return {
    citation: { passage: SECTIONS_PASSAGE, sourceId: "document-1" },
    group: null,
    name,
    questions,
    topicGroups: domains.map(({ name: heading, topics }) => ({ name: heading, topics })),
    topics: domains.flatMap((domain) => domain.topics),
    weight: null,
  };
}

function toDomainSubjects({ domains, group }: { domains: Domain[]; group: string }): Subject[] {
  return domains.map(({ name, topics }) => ({
    citation: { passage: name, sourceId: "document-3" },
    group,
    name,
    questions: null,
    topics,
    weight: null,
  }));
}

function toStructure(subjects: Subject[]): ExamStructure {
  return { formats: [], mock: MOCK, rules: [], subjects };
}

/** Production's shared SAT reading (2 Dec 2026): the College Board domains as each section's headings. */
export const SAT_HEADINGS_READING = toStructure([
  toSection({ domains: READING_WRITING, name: SECTIONS.readingWriting, questions: 54 }),
  toSection({ domains: MATH, name: SECTIONS.math, questions: 44 }),
]);

/**
 * The same domains as production's 28 Nov 2026 re-read saved them: one subject each, grouped by the
 * section the mock scores, with no counts of their own.
 */
export const SAT_SUBJECTS_READING = toStructure([
  ...toDomainSubjects({ domains: READING_WRITING, group: SECTIONS.readingWriting }),
  ...toDomainSubjects({ domains: MATH, group: SECTIONS.math }),
]);

const FE_MECHANICAL_HEADINGS = [
  "Mathematics",
  "Probability and Statistics",
  "Ethics and Professional Practice",
  "Engineering Economics",
  "Electricity and Magnetism",
  "Statics",
  "Dynamics, Kinematics, and Vibrations",
  "Mechanics of Materials",
  "Material Properties and Processing",
  "Fluid Mechanics",
  "Thermodynamics",
  "Heat Transfer",
  "Measurements, Instrumentation, and Controls",
  "Mechanical Design and Analysis",
];

/**
 * Production's shared FE reading (28 Nov 2026), its topics left out: Mechanical alone holds its
 * knowledge areas as headings, and the share read once numbered each finding by its row.
 */
export const FE_READING: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "other" },
    sections: [
      { day: null, kind: "objective", minutes: null, name: "First section", questions: null },
      { day: null, kind: "objective", minutes: null, name: "Second section", questions: null },
    ],
    timeLimitMinutes: 320,
    totalQuestions: 110,
  },
  rules: [],
  subjects: [
    {
      citation: {
        passage: "Knowledge Number of Questions … 1. Mathematics 6–9",
        sourceId: "document-6",
      },
      name: "Chemical",
      questions: null,
      topics: [],
      weight: null,
    },
    {
      citation: {
        passage: "Fundamentals of Engineering (FE) MECHANICAL CBT Exam Specifications",
        sourceId: "document-4",
      },
      name: "Mechanical",
      questions: 110,
      topicGroups: FE_MECHANICAL_HEADINGS.map((name) => ({ name, topics: [] })),
      topics: [],
      weight: null,
    },
  ],
};
