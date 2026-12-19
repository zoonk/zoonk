import { type TestCase } from "@/lib/types";
import { sumLanguageModelUsage } from "@zoonk/ai/provenance/combine-task-provenance";
import { toSectionCalls } from "@zoonk/ai/tasks/curriculum/_utils/skill-graph-sections";
import { type ExamOutline } from "@zoonk/ai/tasks/curriculum/exam-outline";
import {
  type SkillGraphParams,
  generateSkillGraphFrame,
  generateSkillGraphSection,
} from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type PlannedSkillGraph } from "@zoonk/core/library/curriculum/goal-plan-graph";
import {
  addNoticeSections,
  buildNoticeFramePrompt,
  extendNoticeFrame,
  listMissingNoticeSubjects,
} from "@zoonk/core/library/curriculum/notice-graph-sections";
import { type SkillGraphCase, type SkillGraphExpected } from "./library-cases";

const survey = {
  group: null,
  name: "Sampling",
  questions: 6,
  topics: ["Random samples", "Selection bias"],
  weight: null,
};

const report = {
  group: null,
  name: "Survey audit",
  questions: 4,
  topics: ["Audit a poll for selection bias and correct its conclusion"],
  weight: null,
};

const goal = "Prepare for the field survey certificate";

const surveyGraph: PlannedSkillGraph = {
  courses: [
    { countrySpecific: false, key: "stats", levels: ["beginner" as const], title: "Statistics" },
  ],
  estimatedHours: 0.8,
  phases: [
    { estimatedHours: 0.4, milestone: "Draw a sample", title: "Sampling" },
    { estimatedHours: 0.4, milestone: "Spot bias", title: "Checking a survey" },
  ],
  skills: survey.topics.map((topic, index) => ({
    area: survey.name,
    course: "stats",
    description: index ? "Spot who a poll leaves out." : "Choose a random sample.",
    estimatedLessons: 4,
    examWeight: 3,
    key: index ? "bias" : "sample",
    level: "beginner" as const,
    name: index ? "Detect selection bias" : "Draw random samples",
    phase: index + 1,
    prerequisites: index ? ["sample"] : [],
    topics: [topic],
  })),
};

const tolcMath = {
  group: null,
  name: "Matematica di base",
  questions: 20,
  topics: [
    "stime e approssimazioni. Percentuali. Calcolo e trasformazione di semplici espressioni",
    "elevamento a potenza intera di un numero e proprietà delle potenze",
  ],
  weight: null,
};

const tolcBiology = {
  group: null,
  name: "Biologia",
  questions: 5,
  topics: ["l’acqua e le sue caratteristiche, sostanze idrofile e idrofobe"],
  weight: null,
};

const tolcGraph: PlannedSkillGraph = {
  courses: [
    { countrySpecific: false, key: "math", levels: ["intermediate"], title: "Matematica" },
    { countrySpecific: false, key: "bio", levels: ["intermediate"], title: "Biologia" },
  ],
  estimatedHours: 1.5,
  phases: [{ estimatedHours: 1.5, milestone: "Risolvere i quesiti di base", title: "Primi passi" }],
  skills: [...tolcMath.topics, ...tolcBiology.topics].map((topic, index) => ({
    area: index < tolcMath.topics.length ? tolcMath.name : tolcBiology.name,
    course: index < tolcMath.topics.length ? "math" : "bio",
    description: topic,
    estimatedLessons: 4,
    examWeight: 3,
    key: `skill-${index + 1}`,
    level: "intermediate" as const,
    name:
      ["Calcolare percentuali e stime", "Usare le potenze", "Spiegare le proprietà dell’acqua"][
        index
      ] ?? topic,
    phase: 1,
    prerequisites: [],
    topics: [topic],
  })),
};

const EXANI_MODULES = "Módulos de conocimientos disciplinares";

/** The modules production's EXANI-II reading names without a syllabus or a count. */
const exaniNamedModules = [
  "Administración",
  "Aritmética",
  "Biología",
  "Cálculo diferencial e integral",
  "Ciencias de la salud",
  "Derecho",
  "Economía",
  "Filosofía",
  "Física",
  "Historia",
  "Literatura",
  "Matemáticas financieras",
  "Premedicina",
  "Probabilidad y estadística",
  "Psicología",
  "Química",
  "Ciencias sociales",
];

const exaniCore = [
  {
    name: "Comprensión lectora",
    topics: ["Localizar información en un texto", "Interpretar la postura de un autor"],
  },
  { name: "Redacción indirecta", topics: ["Registro lingüístico", "Género textual: ensayo"] },
  { name: "Pensamiento matemático", topics: ["Inecuaciones lineales", "Razones trigonométricas"] },
  {
    name: "Inglés como lengua extranjera",
    topics: ["Identificación de las ideas principales de un texto"],
  },
].map((subject) => ({ ...subject, group: null, questions: 30, weight: null }));

const exaniExperimental = {
  choiceGroup: EXANI_MODULES,
  choiceTake: 2,
  group: null,
  name: "Ciencias experimentales",
  questions: null,
  topics: ["Tipos de reacciones y ecuaciones químicas"],
  weight: null,
};

const exaniGraph: PlannedSkillGraph = {
  courses: [
    { countrySpecific: false, key: "es", levels: ["intermediate"], title: "Español" },
    { countrySpecific: false, key: "mat", levels: ["intermediate"], title: "Matemáticas" },
    { countrySpecific: false, key: "en", levels: ["intermediate"], title: "Inglés" },
    { countrySpecific: false, key: "chem", levels: ["intermediate"], title: "Química" },
  ],
  estimatedHours: 2,
  phases: [{ estimatedHours: 2, milestone: "Resolver reactivos de cada área", title: "Bases" }],
  skills: [...exaniCore, exaniExperimental].flatMap((subject, index) =>
    subject.topics.map((topic, place) => ({
      area: subject.name,
      course: ["es", "es", "mat", "en", "chem"][index] ?? "es",
      description: topic,
      estimatedLessons: 4,
      examWeight: 3,
      key: `exani-${index + 1}-${place + 1}`,
      level: "intermediate" as const,
      name: topic,
      phase: 1,
      prerequisites: [],
      topics: [topic],
    })),
  ),
};

export const NOTICE_CASES: TestCase<SkillGraphExpected, SkillGraphCase>[] = [
  {
    expectations:
      "Teach every listed topic in its own subject. Sampling and reading tables come first. Survey audit belongs entirely in a later round and builds on selection bias. Do not restart numbering for a subject written separately.",
    expected: { laterSubject: report.name },
    id: "en-split-survey-exam",
    userInput: {
      examBlueprint: {
        name: "Field survey certificate",
        notes: [
          "The final audit applies sampling and table reading to a complete survey report. It is assessed only after all foundations.",
        ],
        subjects: [
          survey,
          { ...survey, name: "Reading tables", topics: ["Frequencies", "Percentages"] },
          {
            ...survey,
            name: "Data collection",
            topics: ["Neutral questions", "Recording missing replies"],
          },
          report,
        ],
        topicFrequency: [],
      },
      goal,
      goalKind: "exam",
      language: "en",
    },
  },
  {
    expectations:
      "A revised notice adds Survey audit. Keep the two existing Sampling skills in rounds 1 and 2. Teach the audit in round 2 after selection bias and use the existing skill as its prerequisite. Cover every listed topic.",
    expected: { laterSubject: report.name },
    id: "en-repaired-survey-notice",
    userInput: {
      examBlueprint: {
        name: "Field survey certificate",
        notes: ["The final audit builds on selection bias and concludes the second of two rounds."],
        subjects: [survey, report],
        topicFrequency: [],
      },
      goal,
      goalKind: "exam",
      language: "en",
      repairFrom: surveyGraph,
    },
  },
  {
    expectations:
      "The notice scores Inglese (30 of its questions) but lists no syllabus for it. Inglese gets skills of its own: reading short English texts and the grammar and vocabulary an entrance test for a science degree asks, at about B1. Keep the existing skills as they are.",
    expected: { taughtAreas: ["Inglese"] },
    id: "it-tolc-english-without-syllabus",
    userInput: {
      examBlueprint: {
        name: "TOLC-S",
        notes: [
          "Inglese: in base al risultato ottenuto nella sezione di inglese, una tabella dà un’indicazione sul livello di preparazione iniziale e suggerisce eventuali corsi di lingua da frequentare.",
        ],
        subjects: [
          tolcMath,
          tolcBiology,
          { group: null, name: "Inglese", questions: 30, topics: [], weight: null },
        ],
        topicFrequency: [],
      },
      goal: "Prepararmi al TOLC-S",
      goalKind: "exam",
      language: "it",
      repairFrom: tolcGraph,
    },
  },
  {
    expectations:
      "Candidates take two of the modules, and the notice names most of them without a syllabus. Each named module gets skills of its own at the level of a Mexican university entrance exam, since the learners who pick it sit it. Keep the existing skills as they are.",
    expected: { taughtAreas: exaniNamedModules },
    id: "es-exani-modules-without-syllabus",
    userInput: {
      examBlueprint: {
        name: "EXANI-II",
        notes: [
          "Cada sustentante presenta los cuatro módulos de las áreas transversales y dos módulos de conocimientos disciplinares que fija la institución.",
        ],
        subjects: [
          ...exaniCore,
          ...exaniNamedModules.map((name) => ({
            choiceGroup: EXANI_MODULES,
            choiceTake: 2,
            group: null,
            name,
            questions: null,
            topics: [],
            weight: null,
          })),
          exaniExperimental,
        ],
        topicFrequency: [],
      },
      goal: "Prepararme para el EXANI-II",
      goalKind: "exam",
      language: "es",
      repairFrom: exaniGraph,
    },
  },
];

export async function repairNotice({
  graph,
  params,
  outline,
}: {
  graph: PlannedSkillGraph;
  params: SkillGraphParams;
  outline: ExamOutline;
}) {
  const draft = await generateSkillGraphFrame(buildNoticeFramePrompt({ graph, outline, params }));

  const frame = extendNoticeFrame({
    draft: draft.output,
    graph,
    subjects: listMissingNoticeSubjects({ graph, outline }),
  });

  const written = await Promise.all(
    toSectionCalls(frame.sections).map((sections) =>
      generateSkillGraphSection({ params, part: { frame, library: null, sections } }),
    ),
  );

  const { graph: data } = addNoticeSections({
    frame,
    graph,
    needsCoverage: false,
    outline,
    written,
  });

  const { systemPrompt, userPrompt } = draft;

  return {
    data,
    systemPrompt,
    usage: sumLanguageModelUsage([draft.usage, ...written.map((part) => part.usage)]),
    userPrompt,
  };
}
